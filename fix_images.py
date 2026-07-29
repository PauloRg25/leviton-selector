import json
import mimetypes
import re
import urllib.parse
import urllib.request
from pathlib import Path

root = Path(r"c:\Users\User\Downloads\Leviton-SPD-Selector")
json_path = root / "modelos.json"
images_dir = root / "assets" / "images"
images_dir.mkdir(parents=True, exist_ok=True)

text = json_path.read_text(encoding="utf-8")
match = re.search(r"window\.LEVITON_MODELS\s*=\s*(\[[\s\S]*\])\s*;", text)
if not match:
    raise SystemExit("No se pudo localizar la matriz de modelos en modelos.json")

items = json.loads(match.group(1))


def safe_slug(value):
    slug = re.sub(r"[^a-z0-9]+", "-", str(value).lower()).strip("-") or "modelo"
    return slug


def extract_drive_id(url):
    if not url:
        return None
    parsed = urllib.parse.urlparse(url)
    if "drive.google.com" not in parsed.netloc:
        return None
    if "/file/d/" in parsed.path:
        return parsed.path.split("/file/d/")[1].split("/", 1)[0]
    if "id=" in parsed.query:
        return urllib.parse.parse_qs(parsed.query).get("id", [None])[0]
    return None


def download_image(item):
    original = item.get("imagen") or ""
    if not original:
        return None
    if original.startswith("assets/images/"):
        return original

    drive_id = extract_drive_id(original)
    if not drive_id:
        return None

    local_name = f"{safe_slug(item.get('modelo') or item.get('id') or 'modelo')}-{item.get('id', '0')}"
    ext = ".jpg"
    url = f"https://drive.google.com/uc?export=download&id={drive_id}"

    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=45) as response:
            content_type = response.headers.get_content_type()
            if content_type.startswith("image/"):
                guessed = mimetypes.guess_extension(content_type)
                if guessed:
                    ext = guessed
            data = response.read()
        if not data:
            return None
        if ext == ".jpe":
            ext = ".jpg"
        local_path = images_dir / f"{local_name}{ext}"
        if not local_path.exists():
            local_path.write_bytes(data)
        return f"assets/images/{local_path.name}"
    except Exception:
        return None


for item in items:
    local_path = download_image(item)
    if local_path:
        item["imagen"] = local_path
    else:
        original = item.get("imagen") or ""
        drive_id = extract_drive_id(original)
        if drive_id:
            item["imagen"] = f"https://drive.google.com/uc?export=view&id={drive_id}"

new_text = "window.LEVITON_MODELS = " + json.dumps(items, ensure_ascii=False, indent=4) + ";\n"
json_path.write_text(new_text, encoding="utf-8")
print(f"Procesadas {len(items)} entradas.")
print(f"Carpeta: {images_dir}")
for image in sorted(images_dir.glob("*")):
    print(image.name)
