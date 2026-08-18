from transformers import CLIPProcessor, CLIPModel
from PIL import Image
import torch
import torch.nn.functional as F
from pathlib import Path
import sys


# --------------------------------
# 1. Get ML project directory
# --------------------------------

BASE_DIR = Path(__file__).resolve().parent


# --------------------------------
# 2. Load CLIP
# --------------------------------

model = CLIPModel.from_pretrained(
    "openai/clip-vit-base-patch32"
)

processor = CLIPProcessor.from_pretrained(
    "openai/clip-vit-base-patch32"
)


# --------------------------------
# 3. Convert image -> embedding
# --------------------------------

def get_image_embedding(image):
    inputs = processor(
        images=image,
        return_tensors="pt"
    )

    with torch.no_grad():

        vision_output = model.vision_model(
            pixel_values=inputs["pixel_values"]
        )

        embedding = model.visual_projection(
            vision_output.pooler_output
        )

    embedding = F.normalize(
        embedding,
        p=2,
        dim=-1
    )

    return embedding


# --------------------------------
# 4. Load movie reference images
# --------------------------------

def load_movie_embeddings(movie_folder):

    embeddings = []

    movie_path = (
        BASE_DIR
        / "movie_data"
        / movie_folder
    )

    image_paths = sorted(
        movie_path.glob("*.jpg")
    )

    if not image_paths:
        print(
            f"No reference images found in: "
            f"{movie_path}"
        )
        sys.exit(1)

    for image_path in image_paths:

        image = Image.open(
            image_path
        ).convert("RGB")

        embedding = get_image_embedding(
            image
        )

        embeddings.append(
            embedding
        )

    return embeddings


# --------------------------------
# 5. Compare one frame against
#    one movie
# --------------------------------

def get_average_similarity(
    unknown_embedding,
    movie_embeddings
):

    scores = []

    for embedding in movie_embeddings:

        score = F.cosine_similarity(
            unknown_embedding,
            embedding
        )

        scores.append(
            score.item()
        )

    return sum(scores) / len(scores)


# --------------------------------
# 6. Get frame folder from Node
# --------------------------------

if len(sys.argv) != 2:

    print(
        "Usage: python predict_movie.py "
        "<frame_folder>"
    )

    sys.exit(1)


frame_folder = Path(
    sys.argv[1]
).resolve()


# --------------------------------
# 7. Validate frame folder
# --------------------------------

if not frame_folder.exists():

    print(
        f"Frame folder does not exist: "
        f"{frame_folder}"
    )

    sys.exit(1)


# --------------------------------
# 8. Load extracted frames
# --------------------------------

frame_paths = sorted(
    frame_folder.glob("*.jpg")
)

if not frame_paths:

    print(
        f"No frames found in: "
        f"{frame_folder}"
    )

    sys.exit(1)


print(
    f"Processing frames from: "
    f"{frame_folder}"
)

print(
    f"Total frames: "
    f"{len(frame_paths)}"
)


# --------------------------------
# 9. Load reference embeddings
# --------------------------------

movie_a_embeddings = load_movie_embeddings(
    "movie_a"
)

movie_b_embeddings = load_movie_embeddings(
    "movie_b"
)


# --------------------------------
# 10. Process every uploaded frame
# --------------------------------

movie_a_scores = []
movie_b_scores = []


for frame_path in frame_paths:

    image = Image.open(
        frame_path
    ).convert("RGB")

    unknown_embedding = (
        get_image_embedding(image)
    )

    movie_a_score = (
        get_average_similarity(
            unknown_embedding,
            movie_a_embeddings
        )
    )

    movie_b_score = (
        get_average_similarity(
            unknown_embedding,
            movie_b_embeddings
        )
    )

    movie_a_scores.append(
        movie_a_score
    )

    movie_b_scores.append(
        movie_b_score
    )

    print(
        f"{frame_path.name} -> "
        f"Movie A: {movie_a_score:.4f}, "
        f"Movie B: {movie_b_score:.4f}"
    )


# --------------------------------
# 11. Calculate overall scores
# --------------------------------

final_movie_a_score = (
    sum(movie_a_scores)
    / len(movie_a_scores)
)

final_movie_b_score = (
    sum(movie_b_scores)
    / len(movie_b_scores)
)


# --------------------------------
# 12. Final prediction
# --------------------------------

print(
    "\n=============================="
)

print(
    "FINAL RESULT"
)

print(
    "=============================="
)

print(
    f"Movie A overall score: "
    f"{final_movie_a_score:.4f}"
)

print(
    f"Movie B overall score: "
    f"{final_movie_b_score:.4f}"
)


if final_movie_a_score > final_movie_b_score:

    predicted_movie = "Movie A"

else:

    predicted_movie = "Movie B"


print(
    f"Predicted Movie: "
    f"{predicted_movie}"
)


# Machine-readable output for Node.js
print(
    f"PREDICTION:{predicted_movie}"
)