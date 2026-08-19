import sys
from pathlib import Path
import torch
import torch.nn.functional as F
from transformers import CLIPProcessor, CLIPModel
from PIL import Image

BASE_DIR = Path(__file__).resolve().parent

# --------------------------------
# 1. Load CLIP Model & Processor
# --------------------------------
model = CLIPModel.from_pretrained("openai/clip-vit-base-patch32")
processor = CLIPProcessor.from_pretrained("openai/clip-vit-base-patch32")

# Use GPU if available for faster processing
device = "cuda" if torch.cuda.is_available() else "cpu"
model.to(device)


# --------------------------------
# 2. Embedding Helper Functions
# --------------------------------
def get_image_embeddings(images):
    """Processes a list of PIL images in a single batch."""
    inputs = processor(images=images, return_tensors="pt").to(device)
    with torch.no_grad():
        vision_output = model.vision_model(pixel_values=inputs["pixel_values"])
        embeddings = model.visual_projection(vision_output.pooler_output)
    embeddings = F.normalize(embeddings, p=2, dim=-1)
    return embeddings


# --------------------------------
# 3. Load & Cache Reference Movies
# --------------------------------
def load_movie_embeddings():
    """Loads reference movie embeddings, using cached PyTorch tensors if available."""
    movie_embeddings = {}
    movie_data_dir = BASE_DIR / "movie_data"
    cache_dir = BASE_DIR / "cache"
    cache_dir.mkdir(exist_ok=True)

    for movie_folder in movie_data_dir.iterdir():
        if not movie_folder.is_dir():
            continue

        movie_name = movie_folder.name
        cache_path = cache_dir / f"{movie_name}.pt"

        # Check for cached tensor file
        if cache_path.exists():
            movie_embeddings[movie_name] = torch.load(cache_path, map_location=device)
            continue

        # Process images if cache doesn't exist
        image_paths = sorted(movie_folder.glob("*.jpg"))
        if not image_paths:
            continue

        images = [Image.open(p).convert("RGB") for p in image_paths]
        embeddings = get_image_embeddings(images)

        # Save to cache for future runs
        torch.save(embeddings, cache_path)
        movie_embeddings[movie_name] = embeddings

    return movie_embeddings


# --------------------------------
# 4. Main Script Execution
# --------------------------------
if __name__ == "__main__":
    if len(sys.argv) != 2:
        print("Usage: python predict_movie.py <frame_folder>")
        sys.exit(1)

    frame_folder = Path(sys.argv[1]).resolve()
    if not frame_folder.exists():
        print(f"Frame folder does not exist: {frame_folder}")
        sys.exit(1)

    frame_paths = sorted(frame_folder.glob("*.jpg"))
    if not frame_paths:
        print(f"No frames found in: {frame_folder}")
        sys.exit(1)

    # Load reference movie features
    movie_embeddings = load_movie_embeddings()
    if not movie_embeddings:
        print("No movie reference embeddings found.")
        sys.exit(1)

    # Process input query video frames in batch
    query_images = [Image.open(p).convert("RGB") for p in frame_paths]
    query_embeddings = get_image_embeddings(query_images)

    movie_confidence = {}

    # --------------------------------
    # 5. Calculate Similarity Scores
    # --------------------------------
    for movie_name, ref_embeddings in movie_embeddings.items():
        # Matrix multiplication gives cosine similarity matrix (Query Frames x Reference Images)
        sim_matrix = torch.matmul(query_embeddings, ref_embeddings.T)

        # Max similarity per query frame against reference images
        max_sim_per_frame, _ = torch.max(sim_matrix, dim=1)

        # Top matching average across query frames
        overall_score = torch.mean(max_sim_per_frame).item()
        movie_confidence[movie_name] = overall_score

    # Determine best match
    predicted_movie = max(movie_confidence, key=movie_confidence.get)
    confidence_score = movie_confidence[predicted_movie]

    # --------------------------------
    # 6. Machine-Readable Node Outputs
    # --------------------------------
    print(f"PREDICTION:{predicted_movie}")
    print(f"CONFIDENCE:{confidence_score:.4f}")