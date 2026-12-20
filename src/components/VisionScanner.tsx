"use client";

import { useEffect, useRef, useState } from "react";
import NextImage from "next/image";
import type { ObjectDetection } from "@tensorflow-models/coco-ssd";
import { CATEGORIES, type Category, type Storage } from "@/lib/food";
import { getCatalogWeightKg, PRODUCT_CATALOG, type CatalogProduct } from "@/lib/product-catalog";

interface DetectedFoodDetails {
  name: string;
  tag: string;
  cat: Category;
  storage: Storage;
  kg: number;
  mad: number;
}

export type DetectedFood = DetectedFoodDetails & (
  | {
      source: "detector";
      confidence: number;
      seenFrames: number;
    }
  | {
      source: "model";
      productId: string;
      imageSimilarity: number;
      captionSimilarity: number;
    }
);

interface ProductMatch {
  product: CatalogProduct;
  imageSimilarity: number;
  captionSimilarity: number;
}

interface ProductRecognitionResponse {
  candidates: Array<{
    productId: string;
    imageSimilarity: number;
    captionSimilarity: number;
  }>;
}

const FOOD_LABELS: Record<string, DetectedFoodDetails> = {
  apple: { name: "Apples", tag: "apple", cat: "fruit", storage: "fridge", kg: 0.5, mad: 0 },
  "granny smith": { name: "Apples", tag: "apple", cat: "fruit", storage: "fridge", kg: 0.5, mad: 0 },
  banana: { name: "Bananas", tag: "banana", cat: "fruit", storage: "pantry", kg: 1, mad: 0 },
  orange: { name: "Oranges", tag: "orange", cat: "fruit", storage: "fridge", kg: 0.5, mad: 0 },
  lemon: { name: "Lemons", tag: "lemon", cat: "fruit", storage: "fridge", kg: 0.3, mad: 0 },
  strawberry: { name: "Strawberries", tag: "strawberry", cat: "fruit", storage: "fridge", kg: 0.3, mad: 0 },
  fig: { name: "Figs", tag: "fig", cat: "fruit", storage: "fridge", kg: 0.3, mad: 0 },
  pineapple: { name: "Pineapple", tag: "pineapple", cat: "fruit", storage: "fridge", kg: 1, mad: 0 },
  pomegranate: { name: "Pomegranate", tag: "pomegranate", cat: "fruit", storage: "fridge", kg: 0.4, mad: 0 },
  cucumber: { name: "Cucumber", tag: "cucumber", cat: "veg", storage: "fridge", kg: 0.5, mad: 0 },
  "bell pepper": { name: "Bell peppers", tag: "pepper", cat: "veg", storage: "fridge", kg: 0.3, mad: 0 },
  "head cabbage": { name: "Cabbage", tag: "cabbage", cat: "veg", storage: "fridge", kg: 0.7, mad: 0 },
  tomato: { name: "Tomatoes", tag: "tomato", cat: "veg", storage: "fridge", kg: 0.5, mad: 0 },
  "cherry tomato": { name: "Tomatoes", tag: "tomato", cat: "veg", storage: "fridge", kg: 0.3, mad: 0 },
  broccoli: { name: "Broccoli", tag: "broccoli", cat: "veg", storage: "fridge", kg: 0.5, mad: 0 },
  cauliflower: { name: "Cauliflower", tag: "cauliflower", cat: "veg", storage: "fridge", kg: 0.7, mad: 0 },
  carrot: { name: "Carrots", tag: "carrot", cat: "veg", storage: "fridge", kg: 1, mad: 0 },
  zucchini: { name: "Zucchini", tag: "zucchini", cat: "veg", storage: "fridge", kg: 0.5, mad: 0 },
  "acorn squash": { name: "Squash", tag: "squash", cat: "veg", storage: "fridge", kg: 0.7, mad: 0 },
  "butternut squash": { name: "Squash", tag: "squash", cat: "veg", storage: "fridge", kg: 0.7, mad: 0 },
  "spaghetti squash": { name: "Squash", tag: "squash", cat: "veg", storage: "fridge", kg: 0.7, mad: 0 },
  corn: { name: "Corn", tag: "corn", cat: "veg", storage: "fridge", kg: 0.4, mad: 0 },
  mushroom: { name: "Mushrooms", tag: "mushroom", cat: "veg", storage: "fridge", kg: 0.3, mad: 0 },
  artichoke: { name: "Artichoke", tag: "artichoke", cat: "veg", storage: "fridge", kg: 0.3, mad: 0 },
  sandwich: { name: "Sandwich", tag: "sandwich", cat: "leftovers", storage: "fridge", kg: 0.3, mad: 0 },
  pizza: { name: "Pizza", tag: "pizza", cat: "leftovers", storage: "fridge", kg: 0.5, mad: 0 },
  "hot dog": { name: "Hot dog", tag: "hot dog", cat: "leftovers", storage: "fridge", kg: 0.3, mad: 0 },
  hotdog: { name: "Hot dog", tag: "hot dog", cat: "leftovers", storage: "fridge", kg: 0.3, mad: 0 },
  donut: { name: "Donut", tag: "donut", cat: "leftovers", storage: "fridge", kg: 0.1, mad: 0 },
  cake: { name: "Cake", tag: "cake", cat: "leftovers", storage: "fridge", kg: 0.5, mad: 0 },
  burrito: { name: "Burrito", tag: "burrito", cat: "leftovers", storage: "fridge", kg: 0.3, mad: 0 },
  cheeseburger: { name: "Cheeseburger", tag: "cheeseburger", cat: "leftovers", storage: "fridge", kg: 0.3, mad: 0 },
  "ice cream": { name: "Ice cream", tag: "ice cream", cat: "leftovers", storage: "freezer", kg: 0.5, mad: 0 },
  "french loaf": { name: "Bread", tag: "bread", cat: "bread", storage: "pantry", kg: 0.4, mad: 0 },
  bagel: { name: "Bagel", tag: "bread", cat: "bread", storage: "pantry", kg: 0.1, mad: 0 },
  pretzel: { name: "Pretzel", tag: "bread", cat: "bread", storage: "pantry", kg: 0.1, mad: 0 },
  croissant: { name: "Croissant", tag: "bread", cat: "bread", storage: "pantry", kg: 0.1, mad: 0 },
};

const MAX_FILE_SIZE = 60 * 1024 * 1024;
const MAX_PRODUCT_IMAGE_SIZE = 20 * 1024 * 1024;
const MAX_VIDEO_SECONDS = 45;
const VIDEO_SAMPLES = 8;
const MIN_CONFIDENCE = 0.35;

let modelPromise: Promise<ObjectDetection> | null = null;

function getCatalogDisplayName(product: CatalogProduct) {
  return product.name.toLowerCase().startsWith(product.brand.toLowerCase())
    ? product.name
    : `${product.brand} ${product.name}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseProductRecognition(value: unknown): ProductRecognitionResponse {
  if (!isRecord(value) || !Array.isArray(value.candidates)) {
    throw new Error("The product recognition service returned an invalid response.");
  }

  const candidates = value.candidates.map((candidate) => {
    if (
      !isRecord(candidate)
      || typeof candidate.productId !== "string"
      || typeof candidate.imageSimilarity !== "number"
      || !Number.isFinite(candidate.imageSimilarity)
      || typeof candidate.captionSimilarity !== "number"
      || !Number.isFinite(candidate.captionSimilarity)
    ) {
      throw new Error("The product recognition service returned an invalid candidate.");
    }
    return {
      productId: candidate.productId,
      imageSimilarity: candidate.imageSimilarity,
      captionSimilarity: candidate.captionSimilarity,
    };
  });

  return { candidates };
}

function loadModel() {
  if (!modelPromise) {
    modelPromise = (async () => {
      const tf = await import("@tensorflow/tfjs");
      await tf.ready();
      const { load } = await import("@tensorflow-models/coco-ssd");
      return load({ base: "lite_mobilenet_v2" });
    })().catch((error: unknown) => {
      modelPromise = null;
      throw error;
    });
  }
  return modelPromise;
}

function loadImage(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("This photo could not be opened. Try a JPEG or PNG image."));
    image.src = url;
  });
}

function waitForVideo(video: HTMLVideoElement, event: "loadeddata" | "seeked") {
  if (event === "loadeddata" && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
    return Promise.resolve();
  }
  return new Promise<void>((resolve, reject) => {
    const onReady = () => {
      video.removeEventListener("error", onError);
      resolve();
    };
    const onError = () => {
      video.removeEventListener(event, onReady);
      reject(new Error("This video could not be opened. Try another video file."));
    };
    video.addEventListener(event, onReady, { once: true });
    video.addEventListener("error", onError, { once: true });
  });
}

export function VisionScanner({ onSelect }: { onSelect: (food: DetectedFood) => void }) {
  const uploadInput = useRef<HTMLInputElement>(null);
  const cameraVideo = useRef<HTMLVideoElement>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordingChunks = useRef<Blob[]>([]);
  const recordingTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [cameraMode, setCameraMode] = useState<"photo" | "video" | null>(null);
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [results, setResults] = useState<DetectedFood[]>([]);
  const [productMatches, setProductMatches] = useState<ProductMatch[]>([]);
  const [selectedProductId, setSelectedProductId] = useState("");
  const [showOtherMatches, setShowOtherMatches] = useState(false);

  useEffect(() => {
    const video = cameraVideo.current;
    if (video && cameraStreamRef.current) {
      video.srcObject = cameraStreamRef.current;
      void video.play().catch(() => setError("Could not start the camera preview. Check your browser permissions."));
    }
  }, [cameraMode]);

  useEffect(
    () => () => {
      if (recordingTimeout.current) clearTimeout(recordingTimeout.current);
      const recorder = recorderRef.current;
      if (recorder?.state === "recording") {
        recorder.onstop = null;
        recorder.onerror = null;
        recorder.stop();
      }
      cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    },
    [],
  );

  const closeCamera = () => {
    if (recordingTimeout.current) clearTimeout(recordingTimeout.current);
    recordingTimeout.current = null;
    cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    cameraStreamRef.current = null;
    setCameraMode(null);
    setRecording(false);
  };

  const openCamera = async (mode: "photo" | "video") => {
    setError("");
    setResults([]);
    setProductMatches([]);
    setSelectedProductId("");
    setShowOtherMatches(false);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Camera access requires a secure connection (HTTPS or localhost) and a supported browser.");
      return;
    }
    try {
      closeCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" } },
      });
      cameraStreamRef.current = stream;
      setCameraMode(mode);
    } catch (reason) {
      const cameraError = reason instanceof Error ? reason.name : "";
      setError(
        cameraError === "NotAllowedError" || cameraError === "PermissionDeniedError"
          ? "Camera permission was denied. Allow camera access in your browser settings, then try again."
          : cameraError === "NotFoundError" || cameraError === "DevicesNotFoundError"
            ? "No camera was found on this device."
            : "Could not open the camera. Check that it is connected and not being used by another app.",
      );
    }
  };

  const scanFile = async (file: File) => {
    setError("");
    setResults([]);
    setProductMatches([]);
    setSelectedProductId("");
    setShowOtherMatches(false);
    if (file.size > MAX_FILE_SIZE) {
      setError("Choose a file smaller than 60 MB.");
      return;
    }
    if (!file.type.startsWith("image/") && !file.type.startsWith("video/")) {
      setError("Choose an image or video file.");
      return;
    }

    setBusy(true);
    setStatus("Loading the on-device vision model…");
    const url = URL.createObjectURL(file);

    try {
      const detector = await loadModel();
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Image processing is unavailable in this browser.");

      const frames: HTMLCanvasElement[] = [];
      if (file.type.startsWith("image/")) {
        const image = await loadImage(url);
        const scale = Math.min(1, 640 / Math.max(image.naturalWidth, image.naturalHeight));
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        frames.push(canvas);
      } else {
        const video = document.createElement("video");
        video.preload = "auto";
        video.muted = true;
        video.src = url;
        video.load();
        await waitForVideo(video, "loadeddata");
        if (!Number.isFinite(video.duration) || video.duration <= 0) {
          throw new Error("The video has no readable duration.");
        }
        if (video.duration > MAX_VIDEO_SECONDS) {
          throw new Error("Choose a video that is 45 seconds or shorter.");
        }
        const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
        canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
        canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
        const saveFrame = () => {
          const frame = document.createElement("canvas");
          frame.width = canvas.width;
          frame.height = canvas.height;
          const frameContext = frame.getContext("2d");
          if (!frameContext) throw new Error("Image processing is unavailable in this browser.");
          frameContext.drawImage(video, 0, 0, frame.width, frame.height);
          frames.push(frame);
        };
        saveFrame();
        for (let index = 1; index < VIDEO_SAMPLES; index += 1) {
          const time = Math.min(video.duration - 0.05, (video.duration * index) / (VIDEO_SAMPLES - 1));
          if (time <= video.currentTime) continue;
          const seeked = waitForVideo(video, "seeked");
          video.currentTime = time;
          await seeked;
          saveFrame();
        }
      }

      const detections = new Map<string, { food: DetectedFoodDetails; score: number; frames: Set<number> }>();
      const addFood = (label: string, score: number, frameIndex: number) => {
        const food = FOOD_LABELS[label.trim().toLowerCase()];
        if (!food) return;
        const current = detections.get(food.tag) ?? { food, score: 0, frames: new Set<number>() };
        current.score = Math.max(current.score, score);
        current.frames.add(frameIndex);
        detections.set(food.tag, current);
      };

      for (let index = 0; index < frames.length; index += 1) {
        setStatus(`Scanning frame ${index + 1} of ${frames.length}…`);
        const found = await detector.detect(frames[index], 20, MIN_CONFIDENCE);
        for (const detection of found) {
          addFood(detection.class, detection.score, index);
        }
      }

      const foods = [...detections.values()]
        .map((detection) => ({
          ...detection.food,
          source: "detector" as const,
          confidence: detection.score,
          seenFrames: detection.frames.size,
        }))
        .sort((a, b) => b.confidence - a.confidence);

      setResults(foods);

      if (file.type.startsWith("image/")) {
        if (file.size > MAX_PRODUCT_IMAGE_SIZE) {
          setStatus(foods.length ? "Generic food detection finished." : "");
          setError("Product matching requires an image smaller than 20 MB. The on-device food detector is still available.");
          return;
        }

        setStatus("Ranking the photo against saved product images and product descriptions…");
        try {
          const response = await fetch("/api/product-recognition", {
            method: "POST",
            headers: { "Content-Type": file.type },
            body: file,
          });
          const payload: unknown = await response.json().catch(() => null);
          if (!response.ok) {
            const message = isRecord(payload)
              ? (typeof payload.error === "string" ? payload.error : typeof payload.detail === "string" ? payload.detail : "")
              : "";
            throw new Error(message || `Product recognition failed (${response.status}).`);
          }

          const recognition = parseProductRecognition(payload);
          const matches = recognition.candidates.map((candidate) => {
            const product = PRODUCT_CATALOG.find((item) => item.id === candidate.productId);
            if (!product) {
              throw new Error(`The product catalog is missing ${candidate.productId}.`);
            }
            return {
              product,
              imageSimilarity: candidate.imageSimilarity,
              captionSimilarity: candidate.captionSimilarity,
            };
          });
          setProductMatches(matches);

          if (matches.length > 0) {
            const topMatch = matches[0];
            setSelectedProductId(topMatch.product.id);
            onSelect({
              name: `${getCatalogDisplayName(topMatch.product)} (${topMatch.product.packageSize})`,
              tag: topMatch.product.id.toLowerCase(),
              cat: topMatch.product.category === "dairy" ? "dairy" : "pantry",
              storage: topMatch.product.category === "dairy" ? "fridge" : "pantry",
              kg: getCatalogWeightKg(topMatch.product.packageSize),
              mad: 0,
              source: "model",
              productId: topMatch.product.id,
              imageSimilarity: topMatch.imageSimilarity,
              captionSimilarity: topMatch.captionSimilarity,
            });
            setStatus("SigLIP 2 prefilled its top product suggestion. Scores are not probabilities; verify the package before saving.");
          } else if (foods.length) {
            setStatus("No packaged-product match was returned. Generic food detection is available below.");
          } else {
            setStatus("No catalog match was returned. Try a clearer, closer photo or add the product details manually.");
          }
        } catch (reason) {
          const message = reason instanceof Error ? reason.message : "Product recognition failed.";
          setStatus(foods.length ? "Generic food detection finished." : "");
          setError(`Packaged-product recognition is unavailable: ${message}`);
        }
      } else if (foods.length) {
        setStatus("Select a detected food to review it in the form.");
      } else {
        setStatus("The on-device detector did not recognize a supported food in this video.");
      }
    } catch (reason) {
      setStatus("");
      setError(reason instanceof Error ? reason.message : "The food scan failed. Please try again.");
    } finally {
      URL.revokeObjectURL(url);
      setBusy(false);
    }
  };

  const handleFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) void scanFile(file);
  };

  const chooseProductMatch = ({ product, imageSimilarity, captionSimilarity }: ProductMatch) => {
    const category: Category = product.category === "dairy" ? "dairy" : "pantry";

    onSelect({
      name: `${getCatalogDisplayName(product)} (${product.packageSize})`,
      tag: product.id.toLowerCase(),
      cat: category,
      storage: category === "dairy" ? "fridge" : "pantry",
      kg: getCatalogWeightKg(product.packageSize),
      mad: 0,
      source: "model",
      productId: product.id,
      imageSimilarity,
      captionSimilarity,
    });
    setSelectedProductId(product.id);
    setError("");
    setStatus(`${product.id} selected as the catalog match. Verify the product and enter the date printed on the package.`);
  };

  const capturePhoto = () => {
    const video = cameraVideo.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setError("The camera is not ready yet. Please wait a moment and try again.");
      return;
    }
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) {
      setError("Image processing is unavailable in this browser.");
      return;
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if (!blob) {
        setError("Could not capture this photo. Please try again.");
        return;
      }
      closeCamera();
      void scanFile(new File([blob], "camera-photo.jpg", { type: "image/jpeg" }));
    }, "image/jpeg", 0.9);
  };

  const stopRecording = () => {
    if (recordingTimeout.current) clearTimeout(recordingTimeout.current);
    recordingTimeout.current = null;
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  };

  const startRecording = () => {
    const stream = cameraStreamRef.current;
    if (!stream) return;
    if (typeof MediaRecorder === "undefined") {
      setError("Video recording is not supported by this browser. You can still take a photo or upload a video.");
      return;
    }
    try {
      const mimeType = ["video/webm;codecs=vp8", "video/webm"].find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      recorderRef.current = recorder;
      recordingChunks.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size) recordingChunks.current.push(event.data);
      };
      recorder.onerror = () => {
        closeCamera();
        setError("Video recording failed. Please try again or upload a video.");
      };
      recorder.onstop = () => {
        const blob = new Blob(recordingChunks.current, { type: recorder.mimeType || "video/webm" });
        closeCamera();
        if (!blob.size) {
          setError("The video recording was empty. Please try again.");
          return;
        }
        void scanFile(new File([blob], "camera-video.webm", { type: blob.type }));
      };
      recorder.start();
      setRecording(true);
      setError("");
      recordingTimeout.current = setTimeout(stopRecording, MAX_VIDEO_SECONDS * 1000);
    } catch {
      setError("Could not start video recording. Check camera permissions and try again.");
    }
  };

  const buttonClass = "rounded-xl border border-line px-3 py-2 text-sm font-semibold hover:border-fridge disabled:cursor-wait disabled:opacity-60";

  return (
    <section className="mb-5 rounded-2xl border border-line bg-mint p-4" aria-label="Scan food with computer vision">
      <p className="font-semibold">Scan food with AI</p>
      <p className="mt-1 text-sm text-mute">
        Common foods are detected on this device. Packaged-product photos are sent to your configured FoodSave backend, where SigLIP 2 compares them with catalog images and product descriptions. Photos are not stored by the recognition service.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={buttonClass} disabled={busy || cameraMode !== null} onClick={() => void openCamera("photo")}>
          Take a photo
        </button>
        <button type="button" className={buttonClass} disabled={busy || cameraMode !== null} onClick={() => void openCamera("video")}>
          Record a video
        </button>
        <button type="button" className={buttonClass} disabled={busy} onClick={() => uploadInput.current?.click()}>
          Upload photo or video
        </button>
      </div>
      <input ref={uploadInput} className="sr-only" type="file" accept="image/*,video/*" onChange={handleFile} />

      {cameraMode && (
        <div className="mt-3 grid gap-2">
          <video ref={cameraVideo} autoPlay muted playsInline className="max-h-64 w-full rounded-xl bg-fridge object-contain" aria-label="Live camera preview" />
          <div className="flex flex-wrap gap-2">
            {cameraMode === "photo" ? (
              <button type="button" className={buttonClass} onClick={capturePhoto}>Capture photo</button>
            ) : recording ? (
              <button type="button" className={`${buttonClass} border-harissa text-harissa`} onClick={stopRecording}>Stop and scan video</button>
            ) : (
              <button type="button" className={buttonClass} onClick={startRecording}>Start recording</button>
            )}
            <button type="button" className={buttonClass} disabled={recording} onClick={closeCamera}>Cancel</button>
          </div>
          {recording && <p className="text-sm text-harissa" role="status">Recording… stops automatically after 45 seconds.</p>}
        </div>
      )}

      {busy && (
        <p className="mt-3 text-sm text-mute" role="status" aria-live="polite">
          {status}
        </p>
      )}
      {!busy && status && <p className="mt-3 text-sm text-mute" role="status">{status}</p>}
      {error && <p className="mt-3 rounded-xl bg-harissa/10 px-3 py-2 text-sm text-harissa" role="alert">{error}</p>}

      {results.length > 0 && (
        <ul className="mt-3 grid gap-2">
          {results.map((food) => (
            <li key={food.tag} className="flex items-center justify-between gap-3 rounded-xl bg-glass px-3 py-2">
              <span>
                <span className="block font-medium">{food.name}</span>
                <span className="text-xs text-mute">
                  {food.source === "detector"
                    ? `${Math.round(food.confidence * 100)}% confidence · ${CATEGORIES[food.cat].label}${food.seenFrames > 1 ? ` · seen in ${food.seenFrames} frames` : ""}`
                    : `Image ${food.imageSimilarity.toFixed(3)} · caption ${food.captionSimilarity.toFixed(3)}`}
                </span>
              </span>
              <button type="button" className="shrink-0 rounded-lg bg-fridge px-3 py-2 text-sm font-semibold text-white" onClick={() => onSelect(food)}>
                Review
              </button>
            </li>
          ))}
        </ul>
      )}
      {productMatches.length > 0 && (
        <div className="mt-4 rounded-xl border border-line bg-glass p-3">
          <p className="mb-3 text-sm text-mute">
            Ranked using product-caption and catalog-image retrieval. Scores are not probabilities; confirm the label, variant and size.
          </p>
          <ul className="grid gap-3 sm:grid-cols-2">
            {(showOtherMatches ? productMatches : productMatches.slice(0, 1)).map((match, index) => (
              <li key={match.product.id} className="rounded-xl border border-line bg-white/70 p-2">
                <div className="flex items-center gap-3">
                  <NextImage
                    src={match.product.image}
                    alt={`${match.product.brand} ${match.product.name}`}
                    width={100}
                    height={130}
                    className="h-28 w-20 shrink-0 rounded-lg bg-white object-contain"
                  />
                  <div className="min-w-0">
                    <span className="block text-xs font-semibold text-mute">{match.product.brand} · {match.product.id}</span>
                    <span className="mt-1 block font-medium">{getCatalogDisplayName(match.product)}</span>
                    <span className="mt-1 block text-sm text-mute">{match.product.variant} · {match.product.packageSize}</span>
                    <span className="mt-1 block text-xs text-mute">
                      {index === 0 ? "Top model suggestion · " : ""}image {match.imageSimilarity.toFixed(3)} · caption {match.captionSimilarity.toFixed(3)}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  className="mt-2 w-full rounded-lg bg-fridge px-3 py-2 text-sm font-semibold text-white"
                  onClick={() => chooseProductMatch(match)}
                >
                  {selectedProductId === match.product.id ? "Review filled form" : "Use this suggestion"}
                </button>
                <p className="mt-2 text-[11px] text-mute">
                  Image: Open Food Facts contributors ·{" "}
                  <a className="underline" href={match.product.sourceProductUrl} target="_blank" rel="noopener noreferrer">
                    CC BY-SA 3.0 source
                  </a>
                </p>
              </li>
            ))}
          </ul>
          {productMatches.length > 1 && (
            <button
              type="button"
              className="mt-3 text-sm font-semibold text-fridge underline"
              aria-expanded={showOtherMatches}
              onClick={() => setShowOtherMatches((shown) => !shown)}
            >
              {showOtherMatches ? "Hide other suggestions" : `Show ${productMatches.length - 1} other suggestions`}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
