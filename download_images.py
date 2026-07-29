import json
import re
import urllib.parse
import urllib.request
from pathlib import Path

root = Path(r"c:\Users\User\Downloads\Leviton-SPD-Selector")
json_path = root / "modelos.json"
images_dir = root / "assets" / "images"
images_dir.mkdir(parents=True, exist_ok=True)


def read_models(path):
    text = path.read_text(encoding="utf-8-sig")
    content = text.lstrip("\ufeff \t\r\n")

    if content.startswith("window.LEVITON_MODELS"):
        prefix = "window.LEVITON_MODELS"
        remainder = content[len(prefix):].lstrip()
        if remainder.startswith("="):
            content = remainder[1:].lstrip()
        else:
            equal_sign = remainder.find("=")
            if equal_sign != -1:
                content = remainder[equal_sign + 1:].lstrip()
            else:
                content = remainder

    content = content.rstrip()
    if content.endswith(";"):
        content = content[:-1].rstrip()

    try:
        parsed, _ = json.JSONDecoder().raw_decode(content)
    except json.JSONDecodeError as exc:
        raise SystemExit(f"No se pudo localizar la matriz de modelos en {path.name}: {exc}") from exc

    if not isinstance(parsed, list):
        raise SystemExit(f"No se pudo localizar la matriz de modelos en {path.name}")

    return parsed


def sanitize_name(value):
    cleaned = re.sub(r"[^A-Za-z0-9._-]+", "-", str(value)).strip("-") or "modelo"
    return cleaned


def extract_drive_id(url):
    if not url:
        return None
    parsed = urllib.parse.urlparse(url)
    if "drive.google.com" not in parsed.netloc:
        return None
    if "/file/d/" in parsed.path:
        return parsed.path.split("/file/d/")[1].split("/", 1)[0]
    if parsed.path.startswith("/open"):
        return urllib.parse.parse_qs(parsed.query).get("id", [None])[0]
    if "id=" in parsed.query:
        return urllib.parse.parse_qs(parsed.query).get("id", [None])[0]
    return None


def content_type_to_extension(content_type):
    mapping = {
        "image/png": ".png",
        "image/jpeg": ".jpg",
        "image/jpg": ".jpg",
        "image/webp": ".webp",
        "image/gif": ".gif",
    }
    return mapping.get(content_type, ".png")


def download_to_local(url, model_name):
    drive_id = extract_drive_id(url)
    if not drive_id:
        return None

    candidates = [
        f"https://drive.google.com/uc?export=download&id={drive_id}",
        f"https://drive.google.com/uc?export=download&id={drive_id}&confirm=t",
        f"https://drive.google.com/uc?export=view&id={drive_id}",
    ]

    for candidate in candidates:
        try:
            req = urllib.request.Request(candidate, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=60) as response:
                data = response.read()
                if not data:
                    continue
                content_type = response.headers.get_content_type()
                ext = content_type_to_extension(content_type)
                filename = f"{sanitize_name(model_name)}{ext}"
                target = images_dir / filename
                if target.exists():
                    target.unlink()
                target.write_bytes(data)
                return f"assets/images/{target.name}"
        except Exception as e:
            print(f"ERROR: {e}")
    return None


items = read_models(json_path)
processed_count = len(items)
downloaded_count = 0
errors_count = 0

for item in items:
    image_url = (item.get("imagen") or "").strip()
    if not image_url:
        continue
    if image_url.startswith("assets/images/"):
        continue

    try:
        local_path = download_to_local(image_url, item.get("modelo") or item.get("id") or "modelo")
    except Exception as e:
        errors_count += 1
        print(f"ERROR: {e}")
        item["imagen"] = ""
        continue

    if local_path:
        item["imagen"] = local_path
        downloaded_count += 1
    else:
        errors_count += 1
        item["imagen"] = ""

new_text = "window.LEVITON_MODELS = " + json.dumps(items, ensure_ascii=False, indent=4) + ";\n"
json_path.write_text(new_text, encoding="utf-8")
print(f"Modelos procesados: {processed_count}")
print(f"Imágenes descargadas: {downloaded_count}")
print(f"Errores: {errors_count}")
