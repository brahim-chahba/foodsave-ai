# FoodSave product recognition service

This self-hosted FastAPI service uses the pinned `google/siglip2-base-patch16-224` image-text encoder to compare the uploaded photo with front images and product-description captions from `data/moroccan-product-seed.json`. It returns three candidates using provisional rank fusion that weights caption rank 80% and image rank 20%. The returned cosine similarities are evidence for review, not probabilities; neither the fusion weights nor unknown-product rejection are calibrated.

The service accepts JPEG, PNG, or WebP images up to 20 MB. Uploaded photos are decoded and embedded in memory only; the request image is not written to disk. The first startup downloads the model checkpoint from Hugging Face into its normal local cache (about 1.5 GB). Inference itself runs on this service, not a third-party AI API.

## Run locally on CPU

From the repository root in PowerShell:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install torch --index-url https://download.pytorch.org/whl/cpu
python -m pip install -r backend\requirements.txt
python -m uvicorn backend.app:app --host 127.0.0.1 --port 8000
```

The model is loaded at startup, so the first run can take several minutes. Readiness is available at `http://127.0.0.1:8000/health`. Set `FOODSAVE_TORCH_THREADS` to change the CPU thread count (default: `4`).

The Next.js route proxies photo requests to `http://127.0.0.1:8000` by default. For a separately hosted service, configure `FOODSAVE_VISION_BACKEND_URL` in the Next.js server environment with its base URL. Use a private, trusted endpoint and HTTPS when traffic crosses machines.

## Limitations

- The current index has only nine product photos for nine of the 22 provisional records. Products without a linked front image cannot be retrieved.
- SigLIP 2 performs image/image and image/caption retrieval; it does not run OCR, verify a SKU, or identify arbitrary products absent from this catalog.
- The result is a ranked suggestion for user confirmation. Do not treat the score, product metadata, or suggested package size as verified.
- The checkpoint declares Apache-2.0. The catalog images are attributed to Open Food Facts under CC BY-SA 3.0, but package artwork may have separate rights; this is not commercial-use legal clearance.
