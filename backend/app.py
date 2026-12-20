from __future__ import annotations

import json
import logging
import os
from contextlib import asynccontextmanager
from io import BytesIO
from pathlib import Path
from typing import Any

import torch
from fastapi import FastAPI, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from PIL import Image, ImageOps, UnidentifiedImageError
from torch.nn.functional import normalize
from transformers import AutoModel, AutoProcessor

MODEL_ID = "google/siglip2-base-patch16-224"
MODEL_REVISION = "75de2d55ec2d0b4efc50b3e9ad70dba96a7b2fa2"
PROJECT_ROOT = Path(__file__).resolve().parents[1]
SEED_PATH = PROJECT_ROOT / "data" / "moroccan-product-seed.json"
MAX_IMAGE_BYTES = 20 * 1024 * 1024
MAX_IMAGE_PIXELS = 40_000_000
TOP_K = 3

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("foodsave.vision")


def decode_image(payload: bytes) -> Image.Image:
    try:
        with Image.open(BytesIO(payload)) as source:
            if source.width * source.height > MAX_IMAGE_PIXELS:
                raise HTTPException(status_code=413, detail="Image dimensions are too large.")
            return ImageOps.exif_transpose(source).convert("RGB")
    except HTTPException:
        raise
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as error:
        raise HTTPException(status_code=400, detail="The uploaded file is not a supported image.") from error


class ProductRecognizer:
    def __init__(self) -> None:
        thread_count = int(os.environ.get("FOODSAVE_TORCH_THREADS", "4"))
        if thread_count < 1:
            raise ValueError("FOODSAVE_TORCH_THREADS must be at least 1.")
        torch.set_num_threads(thread_count)
        self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")

        logger.info("Loading %s at pinned revision %s", MODEL_ID, MODEL_REVISION)
        self.processor = AutoProcessor.from_pretrained(
            MODEL_ID,
            revision=MODEL_REVISION,
            trust_remote_code=False,
        )
        self.model = AutoModel.from_pretrained(
            MODEL_ID,
            revision=MODEL_REVISION,
            trust_remote_code=False,
            use_safetensors=True,
        ).to(self.device)
        self.model.eval()

        self.products, catalog_images = self._load_catalog_images()
        self.catalog_image_embeddings = self._encode_images(catalog_images)
        self.catalog_caption_embeddings = self._encode_texts(
            [str(product["caption"]) for product in self.products]
        )
        logger.info(
            "Product recognition ready: %d catalog images on %s",
            len(catalog_images),
            self.device,
        )

    @staticmethod
    def _load_catalog_images() -> tuple[list[dict[str, Any]], list[Image.Image]]:
        with SEED_PATH.open("r", encoding="utf-8") as seed_file:
            seed = json.load(seed_file)

        products: list[dict[str, Any]] = []
        images: list[Image.Image] = []
        for product in seed.get("products", []):
            for entry in product.get("images", []):
                if entry.get("role") != "front":
                    continue
                image_path = (PROJECT_ROOT / entry["path"]).resolve()
                if not image_path.is_relative_to(PROJECT_ROOT):
                    raise ValueError(f"Catalog image path escapes the project root: {entry['path']}")
                if not image_path.is_file():
                    raise FileNotFoundError(f"Catalog image is missing: {image_path}")
                with Image.open(image_path) as source:
                    image = ImageOps.exif_transpose(source).convert("RGB")
                caption = (
                    f"A supermarket product package: {product['brand']} {product['name']}, "
                    f"{product['variant']}, {product['packageSize']}."
                )
                products.append({"id": product["id"], "caption": caption})
                images.append(image)

        if not images:
            raise ValueError(f"No front product images were found in {SEED_PATH}.")
        return products, images

    def _encode_images(self, images: list[Image.Image]) -> torch.Tensor:
        inputs = self.processor(images=images, return_tensors="pt")
        inputs = {name: tensor.to(self.device) for name, tensor in inputs.items()}
        with torch.inference_mode():
            features = self.model.get_image_features(**inputs).pooler_output
        if features is None:
            raise RuntimeError("The SigLIP 2 vision encoder did not produce pooled image features.")
        return normalize(features.float(), p=2, dim=-1)

    def _encode_texts(self, captions: list[str]) -> torch.Tensor:
        inputs = self.processor(text=captions, padding="max_length", return_tensors="pt")
        inputs = {name: tensor.to(self.device) for name, tensor in inputs.items()}
        with torch.inference_mode():
            features = self.model.get_text_features(**inputs).pooler_output
        if features is None:
            raise RuntimeError("The SigLIP 2 encoder did not produce pooled caption features.")
        return normalize(features.float(), p=2, dim=-1)

    def rank(self, image: Image.Image) -> list[dict[str, str | float]]:
        query_embedding = self._encode_images([image])
        image_scores = (
            query_embedding @ self.catalog_image_embeddings.T
        ).squeeze(0).clamp(-1, 1).tolist()
        caption_scores = (
            query_embedding @ self.catalog_caption_embeddings.T
        ).squeeze(0).clamp(-1, 1).tolist()

        scores_by_product: dict[str, dict[str, float]] = {}
        for catalog_product, image_score, caption_score in zip(
            self.products,
            image_scores,
            caption_scores,
            strict=True,
        ):
            product_id = str(catalog_product["id"])
            current = scores_by_product.setdefault(
                product_id,
                {"imageSimilarity": -1.0, "captionSimilarity": -1.0},
            )
            current["imageSimilarity"] = max(current["imageSimilarity"], image_score)
            current["captionSimilarity"] = max(current["captionSimilarity"], caption_score)

        image_ranked = sorted(
            scores_by_product,
            key=lambda product_id: (-scores_by_product[product_id]["imageSimilarity"], product_id),
        )
        caption_ranked = sorted(
            scores_by_product,
            key=lambda product_id: (-scores_by_product[product_id]["captionSimilarity"], product_id),
        )
        image_ranks = {product_id: rank for rank, product_id in enumerate(image_ranked, start=1)}
        caption_ranks = {product_id: rank for rank, product_id in enumerate(caption_ranked, start=1)}
        ranked = sorted(
            scores_by_product,
            key=lambda product_id: (
                0.8 * caption_ranks[product_id] + 0.2 * image_ranks[product_id],
                product_id,
            ),
        )[:TOP_K]
        return [
            {
                "productId": product_id,
                "imageSimilarity": round(scores_by_product[product_id]["imageSimilarity"], 6),
                "captionSimilarity": round(scores_by_product[product_id]["captionSimilarity"], 6),
            }
            for product_id in ranked
        ]


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.recognizer = ProductRecognizer()
    yield
    app.state.recognizer = None


app = FastAPI(title="FoodSave Product Recognition", lifespan=lifespan)


@app.get("/health")
async def health(request: Request) -> dict[str, str | int]:
    recognizer: ProductRecognizer | None = getattr(request.app.state, "recognizer", None)
    if recognizer is None:
        raise HTTPException(status_code=503, detail="Product recognition is still loading.")
    return {
        "status": "ok",
        "model": MODEL_ID,
        "revision": MODEL_REVISION,
        "device": str(recognizer.device),
        "catalogProducts": len({product["id"] for product in recognizer.products}),
    }


@app.post("/recognize")
async def recognize(request: Request) -> dict[str, str | list[dict[str, str | float]]]:
    content_type = request.headers.get("content-type", "").split(";")[0].strip().lower()
    if content_type not in {"image/jpeg", "image/png", "image/webp"}:
        raise HTTPException(status_code=415, detail="Upload a JPEG, PNG, or WebP image.")

    content_length = request.headers.get("content-length")
    if content_length:
        try:
            if int(content_length) > MAX_IMAGE_BYTES:
                raise HTTPException(status_code=413, detail="Image must be smaller than 20 MB.")
        except ValueError as error:
            raise HTTPException(status_code=400, detail="Invalid Content-Length header.") from error

    payload = await request.body()
    if not payload:
        raise HTTPException(status_code=400, detail="The uploaded image is empty.")
    if len(payload) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Image must be smaller than 20 MB.")

    recognizer: ProductRecognizer | None = getattr(request.app.state, "recognizer", None)
    if recognizer is None:
        raise HTTPException(status_code=503, detail="Product recognition is still loading.")
    image = decode_image(payload)
    candidates = await run_in_threadpool(recognizer.rank, image)
    return {
        "model": MODEL_ID,
        "revision": MODEL_REVISION,
        "candidates": candidates,
    }
