#!/usr/bin/env python3
import configparser
import fcntl
import hashlib
import json
import mimetypes
import os
import plistlib
import re
import signal
import shutil
import sqlite3
import socket
import subprocess
import sys
import tempfile
import threading
import unicodedata
import urllib.parse
from datetime import datetime
from contextlib import contextmanager
from functools import lru_cache
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from zoneinfo import ZoneInfo
import calendar_events
import calendar_stickers
import money_budget
import yearly_plan
import caldav
import telegram_calendar
import calendar_delivery
import calendar_todos
import telegram_inbox
import inbox_folder
import thumbnail_cache
import remote_access
from orders import OrderStore, OrderConflict, CARD, SNAPSHOT, is_service_folder
from order_links import OrderLinks
import order_document
import order_deadlines
import file_comments
from mobile_sync import MobileBridge, RUN_LOCK
import image_reports
import invoices
import invoice_preferences
import invoice_buyer_lookup
import invoice_documents
import invoice_discovery
import native_renderers
import icloud_access
import spreadsheet_preview
import recovery_backup
from local_metadata import MetadataStore
import order_folders
import order_creation
import event_folders
import folder_rename
import event_trash
import sketches
from event_folder_undo import EventRenamePending, guard_database
from folder_notes import FolderNotes, FolderNoteConflict, parent_order
import event_relevance
from order_todos import OrderTodos
import file_trash
import object_years
import object_move
import object_orders
import file_uploads
import plotter
import nas_archive
import order_nas_archive
import work_orders
from work_order_list import WorkOrderList
import supplier_purchases
from file_comments import FileCommentConflict
from folder_structure import folder_role, is_catalog_group, client_name, is_catalog_year, is_print_section, in_payroll, in_reconciliations
import catalog_groups
import reconciliations
from folder_structure import can_compose_order, client_path, in_freza, is_freza_task
import client_colors
from client_activity import ClientActivity, ClientActivityConflict
from client_activity import is_inactive
import hidden_orders
from object_activity import ObjectActivity

APP_DIR = Path(__file__).resolve().parent
CONFIG_FILE = APP_DIR / "manager.ini"
STATIC_DIR = APP_DIR / "static"
RELEASE_ID = (APP_DIR / ".release-id").read_text().strip() if (APP_DIR / ".release-id").exists() else "development"
DATA_DIR = APP_DIR / "data"
DATABASE_ONLY = True
STATUSES_FILE = DATA_DIR / "statuses.json"
STATUS_DOCUMENT_NAME = order_document.DOCUMENT
LEGACY_STATUS_DOCUMENT_NAMES = order_document.LEGACY_STATUSES
PRINT_HISTORY_DIR = ".print-history"
STATUS_LOCK = threading.RLock()
PREVIEW_LOCKS = [threading.Lock() for _ in range(32)]
PREVIEW_SLOTS = threading.BoundedSemaphore(4)
PDF_BUILD_LOCK = threading.Lock()
PDF_INFO_CACHE = {}
HANDOFF_STOP = threading.Event()
PRINT_LOCK = threading.RLock()
PRINT_TEXT_EXTENSIONS = {".txt", ".text", ".md", ".rtf", ".textclipping", ""}
MAX_PRINT_BYTES = 2 * 1024 * 1024


# Читает INI и допустимые переопределения окружения, разрешая путь корня.
# При недопустимом состоянии возбуждает ValueError.
def read_config(path=CONFIG_FILE):
    config = configparser.ConfigParser(interpolation=None)
    if not config.read(path, encoding="utf-8"):
        raise ValueError(f"Не найден файл настроек: {path}")
    root_value = os.environ.get("ZIGZAG_DATA_ROOT") or config.get("storage", "root", fallback="").strip()
    if not root_value:
        raise ValueError("Укажите root в секции [storage] файла manager.ini")
    root = Path(root_value).expanduser()
    if not root.is_absolute():
        root = Path(path).resolve().parent / root
    host = os.environ.get("MANAGER_HOST") or config.get("server", "host", fallback="127.0.0.1")
    port = config.getint("server", "port", fallback=8765)
    if not 1 <= port <= 65535:
        raise ValueError("Порт в manager.ini должен быть от 1 до 65535")
    return root.resolve(), host, port


DATA_ROOT, SERVER_HOST, SERVER_PORT = read_config()
STATUS_LABELS = {
    "unspecified": "Не указан",
    "new": "Новый", "measure": "Замеры", "process": "Расчеты", "awaiting_client": "Жду от клиента", "awaiting_payment": "На оплате",
    "done_unpaid": "Готово, но не оплачено", "waiting": "Жду", "offer_later": "Предложить позже",
    "workshop": "В цех", "install": "Монтаж", "rework": "Переделка/доделка",
    "finishing": "Завершение/добивка", "prepare_ahead": "Подготовить заранее", "small_tasks": "Мелочь/мелочи",
    "related": "Связанный", "deferred": "Отложен/возможно",
    "done": "Готово и оплачено", "done_but": "Готово, но…", "cancelled": "Отменён",
    "personal_work": "Личное/в работе", "personal_done": "Личное/готово",
}
FINANCIAL_STATUS_LABELS = order_document.FINANCIAL_STATUS_LABELS
STATUS_KEYWORDS = [
    ("done", ("готово", "итоги", "заверш")),
    ("install", ("монтаж", "установка")),
    ("workshop", ("в цех", "цех", "покрас", "laser", "glass", "freza", "cutter")),
    ("measure", ("замер", "уточн", "список")),
    ("process", ("process", "делаем", "почти", "temp")),
]
EXT_GROUPS = {
    "images": {".jpg", ".jpeg", ".png", ".gif", ".heic", ".heif", ".webp", ".avif", ".tif", ".tiff", ".bmp"},
    "video": {".mov", ".mp4", ".m4v", ".webm", ".avi"},
    "audio": {".mp3", ".wav", ".m4a", ".ogg", ".aac", ".flac"},
    "pdf": {".pdf"},
    "design": {".cdr", ".ai", ".eps", ".svg", ".psd", ".dxf"},
    "docs": {".doc", ".docx", ".xls", ".xlsx", ".xlsm", ".xlsb", ".txt", ".rtf", ".md", ".csv"},
}
TEXT_EXTENSIONS = {".txt", ".md", ".csv", ".tsv", ".json", ".ini", ".log", ".yaml", ".yml", ".xml", ".py", ".js", ".css"}
BROWSER_IMAGES = {".jpg", ".jpeg", ".png", ".gif", ".webp", ".avif", ".bmp", ".svg"}


# Получает экземпляр отдельного кеша миниатюр текущего корня.
# Возвращает `thumbnail_cache.ThumbnailCache(root, data_dir)`.
@lru_cache(maxsize=8)
def _thumbnail_store(root, data_dir):
    return thumbnail_cache.ThumbnailCache(root, data_dir)


# Получает экземпляр отдельного кеша миниатюр текущего корня.
# Возвращает `_thumbnail_store(DATA_ROOT, DATA_DIR)`.
def thumbnail_store():
    return _thumbnail_store(DATA_ROOT, DATA_DIR)


# Нормализует Unicode для устойчивого сравнения имён.
# Возвращает `unicodedata.normalize('NFC', value).casefold()`.
def normalized(value):
    return unicodedata.normalize("NFC", value).casefold()


# Строит нормализованное представление имени служебной папки.
# Возвращает `normalized(name[1:].strip()) if name.startswith('#') else None`.
def hash_folder_name(name):
    return normalized(name[1:].strip()) if name.startswith("#") else None


# Нормализует текст для нечувствительного к регистру поиска.
# Возвращает `re.sub('#\\s*', '#', normalized(value))`.
def search_text(value):
    return re.sub(r"#\s*", "#", normalized(value))


# Проверяет, относится ли папка к редактируемым заданиям печати.
# Возвращает `len(parts) >= 2 and hash_folder_name(parts[0]) == 'work' and (hash_folder_name(parts[1]) == 'print')`.
def is_print_folder(relative):
    parts = Path(relative).parts
    return len(parts) >= 2 and hash_folder_name(parts[0]) == "work" and hash_folder_name(parts[1]) == "print"


# Проверяет допустимую цель задания печати и её привязку.
# При недопустимом состоянии возбуждает ValueError, FileNotFoundError.
def print_target(relative, file=False):
    guard_database(order_store().database, relative)
    target = safe_path(relative)
    if any((DATA_ROOT / Path(*Path(relative).parts[:index + 1])).is_symlink() for index in range(len(Path(relative).parts))):
        raise ValueError("Символические ссылки не редактируются")
    folder = relative_path(target.parent) if file else relative_path(target)
    if not is_print_section(folder):
        raise ValueError("Редактирование доступно только в # work/# print")
    if file:
        if not target.is_file():
            raise FileNotFoundError("Задание не найдено")
        if target.is_symlink() or target.suffix.lower() not in PRINT_TEXT_EXTENSIONS:
            raise ValueError("Выберите текстовый файл задания")
    elif not target.is_dir():
        raise FileNotFoundError("Папка заданий не найдена")
    return target


# Обозначает конфликт изменения в этом модуле.
# Вызывающий обработчик использует тип исключения для отказа без подмены данных.
class PrintConflict(ValueError):
    pass


# Преобразует текст задания между RTF и обычным текстом.
# Запускает внешний процесс; параметры и ограничения заданы в теле функции.
def text_from_rtf(value):
    raw = value.encode("utf-8") if isinstance(value, str) else value
    try:
        result = subprocess.run(["/usr/bin/textutil", "-convert", "txt", "-stdin", "-stdout", "-format", "rtf"],
                                input=raw, capture_output=True, check=True, timeout=15)
        return result.stdout.decode("utf-8")
    except (OSError, subprocess.SubprocessError, UnicodeDecodeError):
        raise ValueError("Не удалось прочитать текст задания")


# Преобразует текст задания между RTF и обычным текстом.
# Возвращает `'{\\rtf1\\ansi\\ansicpg1251\\uc1 ' + ''.join(escaped) + '}'`.
def text_to_rtf(text):
    escaped = []
    units = text.encode("utf-16-le")
    for offset in range(0, len(units), 2):
        unit = int.from_bytes(units[offset:offset + 2], "little")
        if unit in (ord("\\"), ord("{"), ord("}")):
            escaped.append("\\" + chr(unit))
        elif unit == 10:
            escaped.append("\\par\n")
        elif unit == 9:
            escaped.append("\\tab ")
        elif 32 <= unit < 127:
            escaped.append(chr(unit))
        else:
            escaped.append(f"\\u{unit if unit < 32768 else unit - 65536}?")
    return "{\\rtf1\\ansi\\ansicpg1251\\uc1 " + "".join(escaped) + "}"


# Преобразует байты задания печати в текст или обратно в исходный формат.
# При недопустимом состоянии возбуждает ValueError.
def decode_print_document(target, raw):
    extension = target.suffix.lower()
    if extension == ".textclipping":
        try:
            representations = plistlib.loads(raw)["UTI-Data"]
            for key, encoding in (("public.utf8-plain-text", "utf-8"), ("public.utf16-plain-text", "utf-16"), ("public.plain-text", "utf-8")):
                if key in representations:
                    value = representations[key]
                    return (value.decode(encoding) if isinstance(value, bytes) else value), "clipping"
            if "public.rtf" in representations:
                return text_from_rtf(representations["public.rtf"]), "clipping"
        except (plistlib.InvalidFileException, KeyError, TypeError, UnicodeDecodeError, ValueError):
            raise ValueError("Не удалось прочитать текстовое вырезание macOS")
        raise ValueError("В вырезании нет текста")
    if extension == ".rtf":
        return text_from_rtf(raw), "rtf"
    encoding = "utf-8-sig" if raw.startswith(b"\xef\xbb\xbf") else "utf-16" if raw.startswith((b"\xff\xfe", b"\xfe\xff")) else "utf-8"
    try:
        text = raw.decode(encoding)
    except UnicodeDecodeError:
        encoding = "cp1251"
        text = raw.decode(encoding)
    if "\x00" in text:
        raise ValueError("Файл не является текстовым")
    return text, encoding


# Преобразует байты задания печати в текст или обратно в исходный формат.
# При недопустимом состоянии возбуждает ValueError.
def encode_print_document(target, text, encoding="utf-8", original=None):
    if target.suffix.lower() == ".textclipping":
        document = plistlib.loads(original) if original else {}
        document["UTI-Data"] = {"public.utf8-plain-text": text, "public.rtf": text_to_rtf(text)}
        return plistlib.dumps(document, fmt=plistlib.FMT_BINARY)
    if target.suffix.lower() == ".rtf":
        return text_to_rtf(text).encode("ascii")
    try:
        return text.encode(encoding)
    except UnicodeEncodeError:
        raise ValueError("Этот файл не поддерживает введённые символы")


# Разбирает название, ссылку и описание задания печати.
# Возвращает `(lines[0].strip() if header_index else '', title, '\n'.join(remaining))`; либо `(link, lines[0].strip(), '\n'.join(remaining))`.
def split_print_text(text):
    lines = text.replace("\r\n", "\n").split("\n")

    # Проверяет ссылку без использования её цели для обхода документов.
    # Возвращает `parsed.scheme.lower() in {'http', 'https'} and bool(parsed.netloc) and (not any((char.isspace() for char in line)))`.
    def is_link(line):
        parsed = urllib.parse.urlparse(line)
        return parsed.scheme.lower() in {"http", "https"} and bool(parsed.netloc) and not any(char.isspace() for char in line)

    # A labelled title keeps the description unambiguous, including URLs in it.
    header_index = 2 if len(lines) > 2 and is_link(lines[0].strip()) and not lines[1] else 0
    if lines[header_index].startswith("Название: ") or lines[header_index] == "Название:":
        title = lines[header_index].partition(":")[2].strip()
        remaining = lines[header_index + 1:]
        if remaining and not remaining[0]:
            remaining.pop(0)
        return lines[0].strip() if header_index else "", title, "\n".join(remaining)

    for index, line in enumerate(lines):
        link = line.strip()
        if not is_link(link):
            continue
        if index > 0 and lines[0].strip() and all(not item.strip() for item in lines[1:index]):
            remaining = lines[index + 1:]
            if remaining and not remaining[0]:
                remaining.pop(0)
            return link, lines[0].strip(), "\n".join(remaining)
        remaining = lines[:index] + lines[index + 1:]
        if index == 0 and remaining and not remaining[0]:
            remaining.pop(0)
        elif index > 0 and not lines[index - 1] and index + 1 < len(lines) and not lines[index + 1]:
            remaining.pop(index - 1)
        return link, "", "\n".join(remaining)
    return "", "", text


# Собирает текст выпускаемого задания из проверенных полей.
# При недопустимом состоянии возбуждает ValueError.
def compose_print_text(link, description, title=""):
    if not all(isinstance(value, str) for value in (link, description, title)):
        raise ValueError("Укажите название, ссылку и описание текстом")
    if any(char in title for char in "\r\n\x00"):
        raise ValueError("Название должно быть одной строкой")
    link = link.strip()
    parsed = urllib.parse.urlparse(link)
    if link and (parsed.scheme.lower() not in {"http", "https"} or not parsed.netloc or any(char.isspace() for char in link)):
        raise ValueError("Ссылка должна начинаться с http:// или https://")
    text = (link + "\n\n" if link else "") + "Название: " + title.strip() + "\n\n" + description
    if len(text.encode("utf-8")) > MAX_PRINT_BYTES:
        raise ValueError("Задание слишком большое")
    return text


# Читает задание печати из действующего хранилища или прежнего файла.
# Возвращает `_read_print_task(relative)`.
def read_print_task(relative):
    with PRINT_LOCK:
        return _read_print_task(relative)


# Читает задание печати из действующего хранилища или прежнего файла.
# При недопустимом состоянии возбуждает ValueError.
def _read_print_task(relative):
    if DATABASE_ONLY:
        if not isinstance(relative,str) or '\x00' in relative:
            raise ValueError("Выбери задание в # work/# print")
        if not is_print_folder(str(Path(relative).parent)) or Path(relative).name.startswith('.') or len(Path(relative).parts)!=3:
            raise ValueError("Выбери задание в # work/# print")
        current = metadata_store().get("print",relative)
        if current:
            return {**current,"name":Path(relative).name,"modified":current["updated"],"storage":"database"}
        if metadata_store().is_publication(relative):
            raise ValueError("Это выпущенный документ, он не создаёт отдельное задание печати")
        target = print_target(relative,file=True)
        raw = metadata_store().archive(target)
        text,_ = decode_print_document(target,raw)
        link,title,description = split_print_text(text)
        current = metadata_store().put("print",relative,{"title":title,"link":link,"description":description},"missing")
        metadata_store().imported("print",relative)
        return {**current,"name":target.name,"modified":current["updated"],"storage":"database"}
    target = print_target(relative, file=True)
    raw = target.read_bytes()
    if len(raw) > MAX_PRINT_BYTES:
        raise ValueError("Задание слишком большое для редактора")
    text, encoding = decode_print_document(target, raw)
    link, title, description = split_print_text(text)
    return {"path": relative_path(target), "name": target.name, "title": title, "link": link, "description": description,
            "revision": hashlib.sha256(raw).hexdigest(), "modified": target.stat().st_mtime}


# Подбирает свободное имя нового задания печати.
# Возвращает `filename`; либо `name`.
def next_print_name(folder):
    if DATABASE_ONLY:
        stem = "print - "+datetime.now(ZoneInfo("Europe/Moscow")).strftime("%Y-%m-%d")
        number = 1
        while True:
            filename = stem+("" if number==1 else f" ({number})")+".txt"
            if not (folder/filename).exists() and not metadata_store().get("print",relative_path(folder/filename)):
                return filename
            number += 1
    templates = [item for item in folder.iterdir() if visible(item) and item.is_file()
                 and item.suffix.lower() in PRINT_TEXT_EXTENSIONS and re.match(r"^print\s*-\s*\d{4}-\d{2}-\d{2}", item.name, re.I)]
    extension = max(templates, key=lambda item: item.stat().st_mtime).suffix if templates else ".textClipping"
    date = datetime.now(ZoneInfo("Europe/Moscow")).date().isoformat()
    stem = f"print - {date}"
    name, number = stem + extension, 2
    while (folder / name).exists():
        name = f"{stem} ({number}){extension}"
        number += 1
    return name


# Создаёт новый черновик задания печати в выбранном разделе.
# При недопустимом состоянии возбуждает ValueError.
def create_print_task(relative, link, description, title=""):
    if DATABASE_ONLY:
        folder = print_target(relative)
        compose_print_text(link,description,title)  # Existing validation.
        with PRINT_LOCK:
            stem = "print - "+datetime.now(ZoneInfo("Europe/Moscow")).strftime("%Y-%m-%d")
            index = 1
            while True:
                filename = stem+("" if index==1 else f" ({index})")+".txt"
                path = str(Path(relative)/filename)
                if not metadata_store().get("print",path) and not (folder/filename).exists():
                    break
                index += 1
            metadata_store().put("print",path,{"title":title.strip(),"link":link.strip(),"description":description},"missing")
            return read_print_task(path)
    folder = print_target(relative)
    text = compose_print_text(link, description, title)
    with PRINT_LOCK:
        while True:
            target = folder / next_print_name(folder)
            body = encode_print_document(target, text)
            if len(body) > MAX_PRINT_BYTES:
                raise ValueError("Задание слишком большое")
            try:
                descriptor = os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o644)
            except FileExistsError:
                continue
            try:
                with os.fdopen(descriptor, "wb") as stream:
                    stream.write(body)
            except OSError:
                target.unlink(missing_ok=True)
                raise
            return read_print_task(relative_path(target))


# Сохраняет задание печати по версии открытого редактора.
# При недопустимом состоянии возбуждает PrintConflict, ValueError.
def save_print_task(relative, link, description, revision, title=None):
    if DATABASE_ONLY:
        with PRINT_LOCK:
            current = read_print_task(relative)
            title = current["title"] if title is None else title
            compose_print_text(link,description,title)
            metadata_store().put("print",relative,{"title":title.strip(),"link":link.strip(),"description":description},revision)
            return read_print_task(relative)
    target = print_target(relative, file=True)
    with PRINT_LOCK:
        original = target.read_bytes()
        if hashlib.sha256(original).hexdigest() != revision:
            raise PrintConflict("Файл изменён в другой программе. Перезагрузите задание перед сохранением.")
        old_text, encoding = decode_print_document(target, original)
        old_link, old_title, old_description = split_print_text(old_text)
        if title is None:
            title = old_title
        text = compose_print_text(link, description, title)
        if text == old_text or (link.strip() == old_link and title.strip() == old_title and description == old_description):
            return read_print_task(relative)
        body = encode_print_document(target, text, encoding, original)
        if len(body) > MAX_PRINT_BYTES:
            raise ValueError("Задание слишком большое")
        history = target.parent / PRINT_HISTORY_DIR / target.name
        if history.parent.is_symlink() or history.is_symlink():
            raise ValueError("Папка истории не должна быть символической ссылкой")
        history.mkdir(parents=True, exist_ok=True)
        backup = history / (hashlib.sha256(original).hexdigest() + target.suffix)
        if backup.is_symlink():
            raise ValueError("Файл истории не должен быть символической ссылкой")
        if not backup.exists():
            backup.write_bytes(original)
        temporary = target.with_name(".manager-" + target.name + ".tmp")
        try:
            temporary.write_bytes(body)
            temporary.chmod(target.stat().st_mode & 0o777)
            if target.read_bytes() != original:
                raise PrintConflict("Файл изменён в другой программе. Перезагрузите задание перед сохранением.")
            temporary.replace(target)
        finally:
            temporary.unlink(missing_ok=True)
        return read_print_task(relative)


# Строит ключ стабильной сортировки файлов или папок интерфейса.
# Возвращает `[(1, int(part)) if part.isdigit() else (0, normalized(part)) for part in re.split('(\\d+)', path.name)]`.
def sort_key(path):
    return [(1, int(part)) if part.isdigit() else (0, normalized(part)) for part in re.split(r"(\d+)", path.name)]


# Строит ключ стабильной сортировки файлов или папок интерфейса.
# Возвращает `(not path.name.startswith('#'), sort_key(Path(name)))`.
def directory_sort_key(path):
    name = "#" + path.name[1:].strip() if path.name.startswith("#") else path.name
    return (not path.name.startswith("#"), sort_key(Path(name)))


# Строит ключ стабильной сортировки файлов или папок интерфейса.
# Возвращает `tuple((directory_sort_key(Path(part)) for part in Path(relative_folder).parts))`.
def folder_sort_key(relative_folder):
    return tuple(directory_sort_key(Path(part)) for part in Path(relative_folder).parts)


# Отбирает видимые пользовательские записи без служебных скрытых файлов.
# Возвращает `not path.name.startswith('.') and (not path.is_symlink())`.
def visible(path):
    return not path.name.startswith(".") and not path.is_symlink()


# Проверяет границы корня, допустимую область и компоненты пути.
# При недопустимом состоянии возбуждает ValueError.
def safe_path(relative_path=""):
    if not isinstance(relative_path, str):
        raise ValueError("Некорректный путь")
    relative = Path(relative_path)
    if relative.is_absolute() or ".." in relative.parts:
        raise ValueError("Путь за пределами папки данных")
    target = DATA_ROOT / relative
    resolved = target.resolve()
    if resolved != DATA_ROOT and DATA_ROOT not in resolved.parents:
        raise ValueError("Путь за пределами папки данных")
    if any(part.startswith(".") for part in relative.parts):
        raise ValueError("Скрытые файлы недоступны")
    return target


# Преобразует путь в относительный ключ корня документов.
# Возвращает `path.relative_to(DATA_ROOT).as_posix() if path != DATA_ROOT else ''`.
def relative_path(path):
    return path.relative_to(DATA_ROOT).as_posix() if path != DATA_ROOT else ""


# Проверяет точный файл для просмотра или редактирования комментария.
# При недопустимом состоянии возбуждает ValueError, FileNotFoundError.
def comment_file(relative):
    guard_database(order_store().database, relative)
    target = safe_path(relative)
    if any((DATA_ROOT / Path(*Path(relative).parts[:index + 1])).is_symlink() for index in range(len(Path(relative).parts))):
        raise ValueError("Комментарии к символическим ссылкам не редактируются")
    if not target.is_file():
        raise FileNotFoundError("Файл не найден")
    return target


# Проверяет выбранные изображения и запускает создание PDF-отчёта.
# При недопустимом состоянии возбуждает FileNotFoundError, ValueError.
def create_image_report(relative, selected):
    folder = safe_path(relative)
    if not folder.is_dir():
        raise FileNotFoundError("Папка для отчёта не найдена")
    if any((DATA_ROOT / Path(*Path(relative).parts[:index + 1])).is_symlink() for index in range(len(Path(relative).parts))):
        raise ValueError("Отчёт нельзя сохранять через символическую ссылку")
    if not isinstance(selected, list) or not selected or len(selected) > 1000 or any(not isinstance(path, str) for path in selected):
        raise ValueError("Выберите файлы для отчёта")
    items, skipped = [], 0
    for path in dict.fromkeys(selected):
        target = comment_file(path)
        if folder not in target.parents:
            raise ValueError("Выбранный файл находится вне открытой папки")
        if file_group(target) != "images":
            skipped += 1
            continue
        items.append({"path": str(target), "comment": read_file_comment(target)["comment"]})
    if not items:
        raise ValueError("Для PDF-отчёта выберите хотя бы одно изображение")
    if len(items) > image_reports.MAX_IMAGES:
        raise ValueError(f"В один отчёт можно включить до {image_reports.MAX_IMAGES} изображений")
    target, pages = image_reports.create(folder, items, APP_DIR, DATA_DIR)
    return {"path": relative_path(target), "name": target.name, "imageCount": len(items), "skippedCount": skipped, "pages": pages}


# Читает допустимые непосредственные подпапки для дерева навигации.
# Возвращает `sorted((item for item in path.iterdir() if visible(item) and item.is_dir()), key=directory_sort_key)`.
def directory_children(path):
    return sorted((item for item in path.iterdir() if visible(item) and item.is_dir()), key=directory_sort_key)


# Формирует один узел дерева с ролью и сохранёнными признаками папки.
# Распознаёт папку клиента по полному пути, включая клиентов в числовых группах.
def folder_node(path):
    try:
        has_children = any(visible(item) and item.is_dir() for item in path.iterdir())
    except OSError:
        has_children = False
    relative = relative_path(path)
    return {"name": path.name, "path": relative, "hasChildren": has_children,
            "isClient": bool(relative) and relative == client_path(relative)}


# Строит выбранный участок дерева с учётом поиска и неактивных путей.
# При недопустимом состоянии возбуждает FileNotFoundError.
def read_tree(relative="", query="", show_inactive=False):
    target = safe_path(relative)
    if not target.is_dir():
        raise FileNotFoundError("Папка данных не найдена. Проверьте manager.ini")
    inactive = inactive_paths()
    # Получает допустимых непосредственных потомков узла дерева.
    # Возвращает `[item for item in directory_children(path) if show_inactive or not is_inactive(relative_path(item), inactive)]`.
    def children_of(path):
        return [item for item in directory_children(path)
                if show_inactive or not is_inactive(relative_path(item), inactive)]
    # Формирует узел текущего обхода дерева папок.
    # Возвращает `{**folder_node(path), 'inactive': is_inactive(relative_path(path), inactive)}`.
    def node_of(path):
        return {**folder_node(path), "inactive": is_inactive(relative_path(path), inactive)}
    children = children_of(target)
    auxiliary = []
    group_folders = []
    if target == DATA_ROOT:
        auxiliary = [node_of(item) for item in children if item.name.startswith("#")]
        group_folders = [item for item in children if is_catalog_group(item.name)]
        children = [item for item in children if not item.name.startswith("#") and not is_catalog_group(item.name)]
    if query:
        needle = search_text(query.strip())

        # Рекурсивно оставляет только совпавшие с поиском ветви дерева.
        # Возвращает `node`; либо `None`.
        def matching_node(path):
            node = node_of(path)
            try:
                descendants = [result for child in children_of(path) if (result := matching_node(child))]
            except OSError:
                descendants = []
            if needle in search_text(relative_path(path)) or descendants:
                node["children"] = descendants
                return node
            return None

        nodes = [node for item in children if (node := matching_node(item))]
        groups = [node for item in group_folders if (node := matching_node(item))]
    else:
        nodes = [node_of(item) for item in children]
        groups = []
        for item in group_folders:
            node = {**node_of(item), "children": []}
            try:
                node["children"] = [node_of(child) for child in children_of(item)]
            except OSError as error:
                node["error"] = "Не удалось прочитать группу: " + str(error)
            groups.append(node)
    return {"root": str(DATA_ROOT), "rootName": DATA_ROOT.name, "path": relative,
            "children": nodes, "groups": groups, "auxiliary": auxiliary}


# Определяет группу файла по поддерживаемому расширению.
# Возвращает `next((group for (group, extensions) in EXT_GROUPS.items() if path.suffix.lower() in extensions), 'other')`.
def file_group(path):
    return next((group for group, extensions in EXT_GROUPS.items() if path.suffix.lower() in extensions), "other")


# Выбирает просмотрщик по расширению документа.
# Возвращает `'spreadsheet'`; либо `'image'`.
def preview_kind(path):
    ext = path.suffix.lower()
    if ext in spreadsheet_preview.EXTENSIONS:
        return "spreadsheet"
    if ext in BROWSER_IMAGES or ext in {".heic", ".heif", ".tif", ".tiff"}:
        return "image"
    if ext == ".pdf":
        return "pdf"
    if ext in {".mov", ".mp4", ".m4v", ".webm"}:
        return "video"
    if ext in {".mp3", ".wav", ".m4a", ".ogg", ".aac", ".flac"}:
        return "audio"
    if ext in TEXT_EXTENSIONS:
        return "text"
    return "native"


# Читает прежний app-local JSON статусов для отдельной миграции.
# При недопустимом состоянии возбуждает ValueError.
def load_legacy_statuses():
    if not STATUSES_FILE.exists():
        return {}
    records = json.loads(STATUSES_FILE.read_text(encoding="utf-8"))
    if not isinstance(records, dict):
        raise ValueError("Некорректный файл статусов")
    return records


# Находит прежнюю карточку и выполняет файловую нормализацию совместимости.
# При недопустимом состоянии возбуждает ValueError.
def status_document(folder):
    target = folder / STATUS_DOCUMENT_NAME
    with STATUS_LOCK:
        if target.is_symlink() or (target.exists() and not target.is_file()):
            raise ValueError(f"Вместо {STATUS_DOCUMENT_NAME} должен быть обычный текстовый файл")
        legacy = any((folder / name).exists() or (folder / name).is_symlink() for name in order_document.LEGACY_DOCUMENTS)
        service = is_service_folder(relative_path(folder))
        if legacy or (service and target.exists()):
            relative = folder.relative_to(DATA_ROOT)
            if any((DATA_ROOT / Path(*relative.parts[:index + 1])).is_symlink() for index in range(len(relative.parts))):
                raise ValueError("Символические ссылки не редактируются")
            record = order_document.load(folder, STATUS_LABELS)
            clean_service_card = service and bool(order_document.ORDER_FIELDS.intersection(record))
            if service:
                record = order_document.folder_note(record)
            if record and (not target.exists() or clean_service_card):
                order_document.atomic_write(target, order_document.render(record, STATUS_LABELS))
            if target.exists():
                order_document.archive_legacy(folder)
    return target


# Читает поля прежней файловой карточки для совместимого сценария.
# Возвращает `{}`; либо `result`.
def read_status_document(folder, *, include_registration=False, include_todos=False):
    target = status_document(folder)
    if not target.exists():
        return {}
    record = order_document.load(folder, STATUS_LABELS)
    keys = ("status", "financial_status", "note", "registered") if include_registration else ("status", "financial_status", "note")
    result = {key: record[key] for key in keys if key in record}
    if include_todos:
        blocks = record.get("extra_blocks", {})
        result.update(extra_blocks=blocks, todo_items=order_document.read_todos(blocks),
                      purchase_items=order_document.read_purchases(blocks))
    return result


# Записывает прежнюю файловую карточку в совместимом режиме.
# При недопустимом состоянии возбуждает ValueError.
def write_status_document(folder, status, note, financial_status=None, todo_items=order_document.UNSET_TODOS,
                          purchase_items=order_document.UNSET_TODOS):
    with STATUS_LOCK:
        target = status_document(folder)
        record = order_document.load(folder, STATUS_LABELS)
        if is_service_folder(relative_path(folder)):
            record = order_document.folder_note(record)
        else:
            record["status"] = status
            if financial_status is not None:
                record["financial_status"] = financial_status
            if todo_items is not order_document.UNSET_TODOS:
                record["extra_blocks"] = order_document.write_todos(record.get("extra_blocks", {}), todo_items,
                    can_pin=lambda: can_compose_order(DATA_ROOT, relative_path(folder)))
            if purchase_items is not order_document.UNSET_TODOS:
                blocks = record.get("extra_blocks", {})
                if order_document.read_purchases(blocks) is None:
                    raise ValueError("Прежние записи закупок и затрат сохранены. Проверь раздел в !.txt заказа")
                record["extra_blocks"] = order_document.write_purchases(blocks, purchase_items)
        record["note"] = note
        if record.get("schema", 0) < order_document.FORMAT:
            order_document.archive_current(folder)
        order_document.atomic_write(target, order_document.render(record, STATUS_LABELS))


# Проверяет папку перед прежним прямым редактированием статуса.
# При недопустимом состоянии возбуждает ValueError.
def editable_status_folder(relative):
    guard_database(order_store().database, relative)
    target = safe_path(relative)
    if not relative or not target.is_dir():
        raise ValueError("Выберите папку заказа")
    if any((DATA_ROOT / Path(*Path(relative).parts[:index + 1])).is_symlink() for index in range(len(Path(relative).parts))):
        raise ValueError("Символические ссылки не редактируются")
    return target


# Переносит известные прежние статусы по правилам действующего хранилища.
# Возвращает `None`; либо `{'migrated': migrated, 'unresolved': unresolved, 'archive': str(archive)}`.
def migrate_statuses():
    """Move old app-local records into readable files without replacing local edits."""
    with STATUS_LOCK:
        if not STATUSES_FILE.exists():
            return None
        records = load_legacy_statuses()
        migrated, unresolved = 0, []
        pending = {}
        for relative, record in records.items():
            if not isinstance(relative, str) or not isinstance(record, dict):
                unresolved.append(str(relative))
                continue
            candidates = [relative]
            if re.match(r"^\d{4}/", relative):
                candidates.append(relative[5:])
            folder = None
            for candidate in candidates:
                try:
                    folder = editable_status_folder(candidate)
                    break
                except (ValueError, OSError):
                    continue
            try:
                record = order_document.split_statuses(record, STATUS_LABELS)
            except (ValueError, TypeError):
                unresolved.append(relative)
                continue
            status, note = record.get("status"), record.get("note", "")
            if folder is None or not isinstance(status, str) or status not in STATUS_LABELS or not isinstance(note, str):
                unresolved.append(relative)
                continue
            pending.setdefault(relative_path(folder), []).append((relative, folder, status, note, record.get("financial_status", "unspecified")))
        for key, entries in pending.items():
            direct = next((entry for entry in entries if entry[0] == key), None)
            if direct is None and len(entries) != 1:
                unresolved.extend(entry[0] for entry in entries)
                continue
            _, folder, status, note, financial_status = direct or entries[0]
            if not status_document(folder).exists():
                write_status_document(folder, status, note, financial_status)
                migrated += 1
        archive = DATA_ROOT / ".legacy-statuses.json"
        number = 2
        while archive.exists() or archive.is_symlink():
            archive = DATA_ROOT / f".legacy-statuses-{number}.json"
            number += 1
        shutil.move(str(STATUSES_FILE), str(archive))
        return {"migrated": migrated, "unresolved": unresolved, "archive": str(archive)}


# Создаёт хранилище заказов текущего корня и режима сервера.
# Возвращает `OrderStore(DATA_ROOT, DATA_DIR, STATUS_LABELS, database_only=DATABASE_ONLY)`.
def order_store():
    return OrderStore(DATA_ROOT, DATA_DIR, STATUS_LABELS,database_only=DATABASE_ONLY)


# Создаёт адаптер основных метаданных поверх хранилища заказов.
# Возвращает `MetadataStore(order_store())`.
def metadata_store():
    return MetadataStore(order_store())


# Читает комментарий через выбранный режим хранения.
# Возвращает `metadata_store().comment(file) if DATABASE_ONLY else file_comments.read(file)`.
def read_file_comment(file):
    return metadata_store().comment(file) if DATABASE_ONLY else file_comments.read(file)


# Проверяет принадлежность файла к видимой ветке документов на любой глубине.
# Учитывает варианты пробелов и регистра имени # docs.
def in_docs(path):
    return any(part.startswith("#") and part[1:].strip().casefold() == "docs" for part in Path(path).parts)


# Читает или сохраняет актуальность одного файла из # docs.
# Проверяет отпечаток файла и версию SQLite под общей блокировкой переносов.
def document_relevance(relative, payload=None):
    if not DATABASE_ONLY or not isinstance(relative, str) or not in_docs(Path(relative).parent):
        raise ValueError("Выбери документ из папки # docs")
    with file_comments.LOCK:
        target = comment_file(relative)
        if target.name in (STATUS_DOCUMENT_NAME, "!order.txt", *LEGACY_STATUS_DOCUMENT_NAMES):
            raise ValueError("Служебная карточка не получает статус документа")
        key = thumbnail_cache.signature(target.stat())
        store = metadata_store()
        path = store.key(target)
        if payload is None:
            record = store.get("document_relevance", path) or {"value": "none", "revision": "missing"}
        else:
            value = payload.get("value")
            if not isinstance(value, str) or value not in event_relevance.LABELS:
                raise ValueError("Выбери статус документа")
            if payload.get("file_key") != key:
                raise FileCommentConflict("Документ изменился. Обнови папку перед выбором статуса")
            try:
                record = store.put("document_relevance", path, {"value": value}, payload.get("revision"))
            except FileCommentConflict as error:
                raise FileCommentConflict("Статус изменён в другом окне. Проверь текущий статус перед повторным выбором") from error
        return {"path": relative_path(target), "file_key": key, "value": record["value"], "revision": record["revision"]}


# Создаёт адаптер счетов текущей базы и каталога приложения.
# Возвращает `invoices.InvoiceStore(order_store(), APP_DIR)`.
def invoice_store():
    return invoices.InvoiceStore(order_store(), APP_DIR)


# Планирует старый мобильный обмен только при разрешённом режиме.
# Координирует фоновые потоки через локальные события или блокировки.
def schedule_mobile_sync():
    if DATABASE_ONLY:
        return
    threading.Thread(target=MobileBridge(order_store()).run, daemon=True).start()


# Выполняет старый мобильный цикл; при SQLite-only завершается сразу.
# Координирует фоновые потоки через локальные события или блокировки.
def mobile_sync_worker():
    if DATABASE_ONLY:
        return
    while True:
        try:
            MobileBridge(order_store()).run()
        except Exception as error:
            print(f"Обмен с iPhone: {error}", flush=True)
        threading.Event().wait(60)


SCAN_LOCK = threading.Lock()
SCAN_STATE = {"running": False, "folders": 0, "added": 0, "errors": []}


# Запускает один явный фоновый поиск заказов и возвращает его состояние.
# Координирует фоновые потоки через локальные события или блокировки.
def discover_orders():
    with SCAN_LOCK:
        if SCAN_STATE["running"]:
            return dict(SCAN_STATE)
        SCAN_STATE.update(running=True, folders=0, added=0, errors=[])

    # Выполняет фоновое обнаружение и завершает состояние задания даже при ошибке.
    # Передаёт работу `order_store().discover`, `order_store`, `SCAN_STATE['errors'].append`.
    def work():
        try:
            order_store().discover(read_status_document, SCAN_STATE)
        except Exception as error:
            SCAN_STATE["errors"].append(str(error))
        finally:
            SCAN_STATE["running"] = False
            schedule_order_sync()
            schedule_todo_refresh()

    threading.Thread(target=work, daemon=True).start()
    return dict(SCAN_STATE)


# Запускает фоновую обработку очередей хранилищ и документов.
# Координирует фоновые потоки через локальные события или блокировки.
def schedule_order_sync():
    # Обрабатывает сохранённую очередь синхронизации или публикации.
    # Передаёт работу `order_store().sync`, `order_store`, `folder_note_store().sync`.
    def sync():
        order_store().sync()
        folder_note_store().sync()
        client_activity_store().sync()
        object_activity_store().sync()
        invoice_store().sync()
        if DATABASE_ONLY:
            metadata_store().sync()
    if not HANDOFF_STOP.is_set():
        threading.Thread(target=sync, daemon=False).start()


# Сериализует перенос объекта с мобильным обменом и записями файловых редакторов.
# Внутри операции порядок следующих блокировок совпадает с переименованием папок.
@contextmanager
def object_move_locks():
    with RUN_LOCK, file_comments.LOCK, PRINT_LOCK, STATUS_LOCK:
        yield


# Обновляет фоновые сводки и очереди после проверенного переноса объекта.
# Запускается после освобождения блокировок операции.
def refresh_after_object_move():
    schedule_order_sync()
    schedule_todo_refresh()


# Создаёт адаптер заметок папок с прежним подготовщиком импорта.
# Возвращает `FolderNotes(order_store(), status_document)`.
def folder_note_store():
    return FolderNotes(order_store(), status_document)


# Проверяет точный эскиз, папку заказа и привязку запроса.
# При недопустимом состоянии возбуждает FolderNoteConflict.
def sketch_target(relative, key=None):
    folder = sketches.folder_path(relative)
    target = comment_file(relative)
    order_store().require_order_folder(Path(folder).parent.as_posix())
    if key is not None and key != file_comments.binding(target):
        raise FolderNoteConflict("Страница относится к другому эскизу. Обнови страницу")
    return target


# Собирает метаданные непосредственных CDR и сохранённую актуальность.
# Возвращает `sorted(result, key=lambda item: (sort_key(Path(item['name'])), item['folder']))`.
def read_sketches(directories, warnings):
    result = []
    thumbnail_entries = []
    notes = FolderNotes(order_store())
    for folder in directories:
        if not sketches.cdr_folder(folder.name) or folder.is_symlink():
            continue
        record, error = None, ""
        try:
            record = notes.read(relative_path(folder))
        except (OSError, ValueError) as problem:
            error = str(problem)
            try:
                record = notes.get(relative_path(folder))
            except (OSError, ValueError):
                pass
        try:
            for file in sorted(folder.iterdir(), key=sort_key):
                if not visible(file) or not sketches.sketch_name(file.name) or not file.is_file():
                    continue
                try:
                    info = file.stat()
                    result.append({"name": file.name, "path": relative_path(file), "folder": relative_path(folder),
                                   "key": file_comments.binding(file), "preview_version": sketches.fingerprint(file),
                                   "thumbnail_key": thumbnail_cache.signature(info),
                                   "relevance": sketches.info(record, file.name, error)})
                    thumbnail_entries.append((relative_path(file), info))
                except OSError as problem:
                    warnings.append("Не удалось прочитать эскиз: " + file.name + ": " + str(problem))
        except OSError as problem:
            warnings.append("Не удалось прочитать эскизы: " + folder.name + ": " + str(problem))
    if thumbnail_entries:
        try:
            thumbnail_store().observe(thumbnail_entries, requested=True)
        except (OSError, sqlite3.Error, ValueError):
            warnings.append('Локальная база превью временно недоступна')
    return sorted(result, key=lambda item: (sort_key(Path(item["name"])), item["folder"]))


# Создаёт адаптер индекса активности нужной роли папки.
# Возвращает `ClientActivity(order_store(), STATUS_LOCK)`.
def client_activity_store():
    return ClientActivity(order_store(), STATUS_LOCK)


# Создаёт адаптер индекса активности нужной роли папки.
# Возвращает `ObjectActivity(order_store(), STATUS_LOCK)`.
def object_activity_store():
    return ObjectActivity(order_store(), STATUS_LOCK)


# Читает множество неактивных путей из индекса базы.
# Возвращает `client_activity_store().inactive_paths() | object_activity_store().inactive_paths()`.
def inactive_paths():
    return client_activity_store().inactive_paths() | object_activity_store().inactive_paths()


# Собирает главную сводку заказов, календаря и задач из SQLite.
# Формирует возвращаемое значение из проверенного локального состояния.
def listed_orders():
    store = order_store()
    activity = client_activity_store()
    objects = object_activity_store()
    visible = OrderTodos(store).attach(objects.visible_orders(activity.visible_orders(store.list())))
    return {"orders": [order for order in visible if not work_orders.in_work(order["path"]) and not work_orders.archived(order)],
            "calendar_supplier_orders": [order for order in visible if order["work_supplier"]],
            "calendar_events": calendar_events.CalendarEvents(store).list(),
            "calendar_stickers": calendar_stickers.listed(store),
            **money_budget.snapshot(store),
            "client_colors": client_colors.catalog(store),
            "calendar_invoice_plans": invoice_store().calendar_plans([order for order in visible if not work_orders.in_work(order['path'])]),
            "favorites": [order for order in visible if order["is_favorite"] is True and not work_orders.archived(order)],
            "deadline_week_options": order_deadlines.week_options(),
            "deadline_highlights": order_deadlines.highlight_settings(store),
            "unregistrations": objects.visible_orders(activity.visible_orders([
                order for order in store.pending_unregistrations() if not work_orders.in_work(order["path"])])), "scan": dict(SCAN_STATE),
            "storage":metadata_store().status() if DATABASE_ONLY else {"database_only":False}}


# Собирает доступные зарегистрированные заказы для календаря CalDAV.
# Читает SQLite, исключает архивную продукцию и сохраняет заказы поставщикам.
def caldav_orders():
    visible = object_activity_store().visible_orders(client_activity_store().visible_orders(order_store().list()))
    return [order for order in visible if not work_orders.archived(order) and
            (not work_orders.in_work(order['path']) or order['work_supplier'])]


# Собирает и отправляет календарь для команды бота без браузера пользователя.
# Использует одну сводку и общий период для PNG, задач и стикеров.
def send_calendar_command():
    from datetime import datetime, timezone
    now = datetime.now(timezone.utc)
    snapshot = listed_orders()
    start, through = calendar_delivery.period(snapshot, now)
    image = calendar_delivery.render(snapshot, APP_DIR, DATA_DIR, now)
    return telegram_calendar.send(image, start, DATA_DIR, through=through,
                                  todo_text=calendar_todos.digest(snapshot, start, through),
                                  sticker_text=calendar_stickers.digest(snapshot, start, through))


# Собирает список заказов выбранного объекта по сохранённому каталогу.
# Возвращает `object_orders.ObjectOrders(order_store()).read(relative, inactive=inactive_paths(), show_inactive=show_inactive)`.
def listed_object_orders(relative, show_inactive=False):
    return object_orders.ObjectOrders(order_store()).read(relative, inactive=inactive_paths(), show_inactive=show_inactive)


# Собирает список производственного раздела по сохранённому каталогу.
# Возвращает `WorkOrderList(order_store()).read(relative)`.
def listed_work_orders(relative):
    return WorkOrderList(order_store()).read(relative)


METADATA_REFRESH = threading.Event()


# Выполняет первоначальный импорт, восстановление намерений и резервные снимки.
# Передаёт работу `METADATA_REFRESH.clear`, `metadata_store().backup`, `metadata_store`.
def metadata_worker():
    if not DATABASE_ONLY:
        return
    refresh = True
    while True:
        METADATA_REFRESH.clear()
        try:
            metadata_store().backup("before-migration")
            OrderLinks(order_store()).migrate_statuses()
            order_creation.recover(order_store())
            if refresh or metadata_store().status()["errors"]:
                metadata_store().migrate(sys.modules[__name__])
                metadata_store().imported("migration","")
            metadata_store().backup("daily")
        except Exception as error:
            metadata_store().error("migration","",error)
            print(f"Перенос метаданных в базу: {error}",flush=True)
        refresh = METADATA_REFRESH.wait(60)


# Обновляет индексы активности, сохраняя последние данные при ошибках.
# Координирует фоновые потоки через локальные события или блокировки.
def client_activity_worker():
    # File markers are authoritative once exported. Failed reads retain the index.
    while True:
        for activity in (client_activity_store(), object_activity_store()):
            try:
                activity.refresh()
            except Exception as error:
                print(f"Активность {activity.entity}: {error}", flush=True)
        threading.Event().wait(300)


TODO_REFRESH = threading.Event()
TODO_REFRESH_PATHS = set()
TODO_REFRESH_LOCK = threading.Lock()


# Сигнализирует фоновому работнику о явном обновлении задач.
# Передаёт работу `TODO_REFRESH_PATHS.add`, `TODO_REFRESH.set`.
def schedule_todo_refresh(relative=None):
    if relative:
        with TODO_REFRESH_LOCK:
            TODO_REFRESH_PATHS.add(relative)
    TODO_REFRESH.set()


# Обновляет каталог вложенных задач вне обработчика обычного опроса.
# Передаёт работу `TODO_REFRESH.clear`, `tuple`, `TODO_REFRESH_PATHS.clear`.
def order_todo_worker():
    while True:
        TODO_REFRESH.clear()
        try:
            with TODO_REFRESH_LOCK:
                paths = tuple(TODO_REFRESH_PATHS)
                TODO_REFRESH_PATHS.clear()
            OrderTodos(order_store()).refresh(paths)
        except Exception as error:
            print(f"Обновление To-do папок: {error}", flush=True)
        TODO_REFRESH.wait(300)


# Повторяет обработку очередей документов с установленной паузой.
# Координирует фоновые потоки через локальные события или блокировки.
def order_sync_worker():
    while not HANDOFF_STOP.is_set():
        try:
            order_store().sync()
            folder_note_store().sync()
            client_activity_store().sync()
            object_activity_store().sync()
            invoice_store().sync()
            if DATABASE_ONLY:
                metadata_store().sync()
        except Exception as error:
            print(f"Выгрузка заказов: {error}", flush=True)
        HANDOFF_STOP.wait(15)


# Выбирает сохранённое состояние папки для текущего представления.
# Возвращает `{**role, 'service': True, 'note': read_status_document(path).get('note', ''), 'statusSource': 'manual'}`.
def folder_status(path, directories):
    relative = relative_path(path)
    role = folder_role(DATA_ROOT, relative)
    if role['folderKind'] == 'reconciliation':
        item = reconciliations.Reconciliations(order_store()).open(relative)
        return {**role, 'reconciliation': item, 'todoComposition': True, 'service': False, 'noteOnly': True, 'eventFolder': False,
                'note': item['note'], 'todo_items': item['todo_items'], 'purchase_items': [], 'extra_blocks': {},
                'status': 'unspecified', 'financial_status': 'unspecified', 'statusSource': 'database'}
    role['todoComposition'] = can_compose_order(DATA_ROOT, relative, role)
    reconciliation_warnings = []
    if role['folderKind'] == 'reconciliations_root':
        for child in directories:
            if child.name.startswith(('.', '#')) or child.is_symlink():
                continue
            try:
                reconciliations.Reconciliations(order_store()).open(relative_path(child))
            except (ValueError, OSError) as error:
                reconciliation_warnings.append(child.name + ': ' + str(error))
    service = is_service_folder(relative)
    owner = parent_order(DATA_ROOT, relative) if relative else None
    if DATABASE_ONLY:
        order = order_store().get(relative,include_unregistered=True) if relative else None
        role["orderWasRegistered"] = bool(order)
        if order and order["registered"]:
            return {**role,"service":False,"status":order["status"],"financial_status":order["financial_status"],"note":order["note"],
                    "todo_items":order["todo_items"],"purchase_items":order["purchase_items"],"extra_blocks":order["extra_blocks"],"statusSource":"database","order":order}
        record = folder_note_store().read(relative)
        body = record["card"]
        note_only = not role["canRegisterOrder"] or bool(order) or body.get("registered") is False
        return {**role,"reconciliationWarnings":reconciliation_warnings,"service":service,"noteOnly":note_only,"eventFolder":bool(owner),"folderNote":record,"draftCard":body,
                "note":record["note"],"todo_items":record["todo_items"],"purchase_items":order_document.read_purchases(body.get("extra_blocks",{})),
                "extra_blocks":record["extra_blocks"],"status":body.get("status","new"),"financial_status":body.get("financial_status","unspecified"),"statusSource":"database"}
    if service and not owner:
        return {**role, "service": True, "note": read_status_document(path).get("note", ""), "statusSource": "manual"}
    order = order_store().get(relative, include_unregistered=True)
    if order and order["registered"]:
        return {**role, "service": False, "status": order["status"], "financial_status": order["financial_status"], "note": order["note"],
                "todo_items": order["todo_items"], "purchase_items": order["purchase_items"], "extra_blocks": order["extra_blocks"], "statusSource": "database", "order": order}
    if order and order["sync_pending"]:
        return {**role, "service": False, "noteOnly": True, "note": order["note"], "statusSource": "database",
                "registrationPending": True, "registrationError": order["sync_error"]}
    if owner:
        record = folder_note_store().read(relative)
        return {**role, "service": service, "noteOnly": True, "eventFolder": True, "folderNote": record,
                "note": record["note"], "todo_items": record["todo_items"], "extra_blocks": record["extra_blocks"], "statusSource": "database"}
    record = read_status_document(path, include_registration=True, include_todos=True)
    haystack = normalized(" ".join([path.name] + [item.name for item in directories]))
    guessed = next((status for status, words in STATUS_KEYWORDS if any(word in haystack for word in words)), "new")
    return {**role, "service": False, "noteOnly": not role["canRegisterOrder"] or bool(order) or record.get("registered") is False,
            "status": record.get("status", guessed), "note": record.get("note", ""),
            "financial_status": record.get("financial_status", "unspecified"),
            "todo_items": record.get("todo_items", []), "purchase_items": record.get("purchase_items", []), "extra_blocks": record.get("extra_blocks", {}),
            "statusSource": "manual" if record.get("status") else "auto"}


# Лениво выбирает обложку задания фрезеровки при явном запросе.
# При недопустимом состоянии возбуждает ValueError, FileNotFoundError.
def freza_preview_target(relative):
    """Select a cover lazily; listing tasks never reads attachment contents."""
    parts = Path(relative).parts
    if not in_freza(relative) or len(parts) < 3 or not is_freza_task(Path(*parts[:3]).as_posix()):
        raise ValueError("Выбери задание на фрезеровку")
    target = safe_path(relative)
    if len(parts) > 3:
        target = comment_file(relative)
        if not sketches.sketch_name(target.name):
            raise ValueError("Выбери файл CDR задания")
        return target
    target = editable_status_folder(relative)
    for current, dirs, names in os.walk(target, followlinks=False):
        current = Path(current)
        dirs[:] = sorted(name for name in dirs if visible(current / name))
        candidates = [current / name for name in sorted(names) if visible(current / name) and (current / name).is_file()]
        image = next((item for item in candidates if preview_kind(item) == "image"), None)
        cdr = next((item for item in candidates if sketches.sketch_name(item.name)), None)
        if image or cdr:
            return comment_file(relative_path(image or cdr))
    raise FileNotFoundError("В задании пока нет изображения или CDR для превью")


# Собирает представление папки и разрешённые файлы её роли.
# Год в группе годов показывает подпапки без обхода файлов; заказ клиента получает блоки материалов.
def read_folder(relative="", show_inactive=False):
    target = safe_path(relative)
    if not target.is_dir():
        raise FileNotFoundError("Папка не найдена")
    directories = directory_children(target)
    status = folder_status(target, directories)
    if status["folderKind"] == "client":
        status["clientActivity"] = client_activity_store().read(relative_path(target))
    elif status["folderKind"] == "object":
        status["objectActivity"] = object_activity_store().read(relative_path(target))
    inactive = inactive_paths()
    # Прямое открытие неактивной папки сохраняет доступ к её содержимому.
    # В остальных контейнерах скрыты отдельно отмеченные дочерние поддеревья.
    hidden_children = {path for path in inactive if not is_inactive(relative, {path})}
    if not show_inactive:
        directories = [item for item in directories if not is_inactive(relative_path(item), hidden_children)]
    files, warnings = [], list(status.get('reconciliationWarnings', []))
    print_view = is_print_section(relative)
    freza_section = in_freza(relative) and len(Path(relative).parts) == 2
    freza_task = is_freza_task(relative)
    catalog_year = is_catalog_year(DATA_ROOT, relative)
    files_scope = "folder" if freza_task else "events" if status["folderKind"] == "order" or status.get("order") else (
        "subfolders" if not print_view and (catalog_year or status["folderKind"] in {"client", "object", "catalog_group", "supplier_root", "work_root", "moneys_root", "work_section", "moneys_section", "reconciliations_root", "reconciliation", "bills_root"}) else "folder")
    if files_scope == "subfolders" and plotter.is_cutter(target.name):
        files_scope = "plotter"
    hide_files = files_scope != "folder"
    folder_count = len(directories) if hide_files or print_view or status['folderKind'] == 'bills_inbox' else 0
    can_manage_service_folders = order_folders.can_manage_service_folders(relative, status)
    service_folders = None
    if can_manage_service_folders:
        try:
            service_folders = order_folders.service_folders(order_store(), relative, role=status)
        except (OSError, ValueError, sqlite3.Error) as error:
            warnings.append("Не удалось проверить служебные папки: " + str(error))
    order_file_folder_kinds = ()
    if status["folderKind"] == "reconciliation" or (status["folderKind"] == "order" and in_payroll(relative)):
        order_file_folder_kinds = ("docs",)
    elif status["folderKind"] == "order" and not freza_task:
        order_file_folder_kinds = ("cutter", "freza", "docs")
        if can_manage_service_folders:
            order_file_folder_kinds += ("pvc", "alum")
    order_file_folders = [folder for folder in directories
                          if folder.name.startswith("#") and folder.name[1:].strip().casefold() in order_file_folder_kinds
                          and not folder.is_symlink()]
    order_file_folders.sort(key=lambda folder: (order_file_folder_kinds.index(folder.name[1:].strip().casefold()), sort_key(folder)))
    file_roots = [target] if not hide_files or files_scope == "plotter" else order_file_folders

    # Сохраняет ошибку обхода, не выдавая неполный результат за полный.
    # Передаёт работу `warnings.append`.
    def walk_error(error):
        warnings.append(f"Не удалось прочитать папку: {error.filename}")

    thumbnail_entries = []
    documents = []
    for current, dirs, names in (entry for root in file_roots for entry in os.walk(root, onerror=walk_error, followlinks=False)):
        current_path = Path(current)
        docs_view = DATABASE_ONLY and not print_view and in_docs(current_path.relative_to(DATA_ROOT))
        dirs[:] = [name for name in dirs if visible(current_path / name)]
        if print_view or status['folderKind'] == 'bills_inbox' or files_scope == "plotter":
            dirs[:] = []  # Print sources and incoming bills list only immediate files.
        if not hide_files:
            folder_count += len(dirs)
        if target == DATA_ROOT:
            dirs[:] = []  # List clients at home without scanning all their orders.
        for name in names:
            if name in (STATUS_DOCUMENT_NAME, "!order.txt", *LEGACY_STATUS_DOCUMENT_NAMES):
                continue
            file = current_path / name
            action = plotter.file_action(relative_path(file)) if not print_view else None
            if files_scope == "plotter" and not action:
                continue
            if print_view and (file.suffix.lower() not in PRINT_TEXT_EXTENSIONS or (DATABASE_ONLY and metadata_store().is_publication(relative_path(file)))):
                continue
            if not visible(file) or not file.is_file():
                continue
            try:
                stat = file.stat()
            except OSError:
                warnings.append(f"Не удалось прочитать файл: {name}")
                continue
            try:
                comment = "" if print_view else read_file_comment(file)["comment"]
            except (OSError, ValueError):
                comment = ""
                warnings.append(f"Не удалось прочитать комментарий: {name}")
            files.append({"name": name, "path": relative_path(file),
                          "folder": current_path.relative_to(target).as_posix() if current_path != target else "",
                          "size": stat.st_size, "modified": stat.st_mtime,
                          "type": file_group(file), "preview": "cdr" if in_freza(relative) and sketches.sketch_name(file.name) else preview_kind(file),
                          "extension": file.suffix.lstrip(".").upper() or "ФАЙЛ", "comment": comment,
                          "comment_key": file_comments.binding(file)})
            if action:
                files[-1]["plotterAction"] = action
                if action == "convert":
                    files[-1]["plotterSourceKey"] = thumbnail_cache.signature(stat)
            if docs_view:
                files[-1]["document_relevance"] = {"file_key": thumbnail_cache.signature(stat), "value": "none", "revision": "missing"}
                documents.append(files[-1])
            if thumbnail_cache.supported(file):
                files[-1]['thumbnail_key'] = thumbnail_cache.signature(stat)
                thumbnail_entries.append((relative_path(file), stat))
    if documents:
        store = metadata_store()
        scope = store.key(target)
        # '/' сразу предшествует '0', поэтому диапазон выбирает только потомков папки.
        with store.connect() as db:
            records = {row["path"]: store.record(row) for row in db.execute(
                "SELECT * FROM metadata_records WHERE kind='document_relevance' AND path>=? AND path<?",
                (scope + "/", scope + "0"))}
        for file in documents:
            record = records.get(store.key(DATA_ROOT / file["path"]))
            if record:
                file["document_relevance"].update(value=record["value"], revision=record["revision"])
    if thumbnail_entries:
        try:
            thumbnail_store().observe(thumbnail_entries, requested=True)
        except (OSError, sqlite3.Error, ValueError):
            warnings.append('Локальная база превью временно недоступна; повторим автоматически')
    if print_view and DATABASE_ONLY:
        for file in list(files):
            try:
                if Path(file["path"]).suffix.lower() in PRINT_TEXT_EXTENSIONS and not metadata_store().is_publication(file["path"]):
                    read_print_task(file["path"])
            except (OSError,ValueError) as error:
                warnings.append("Не удалось перенести задание: "+file["name"]+" · "+str(error))
        with metadata_store().connect() as db:
            records = list(db.execute("SELECT * FROM metadata_records WHERE kind='print' ORDER BY updated DESC"))
        files = [{"name":Path(row["path"]).name,"path":row["path"],"modified":row["updated"],"size":len(row["data"].encode()),
                  "folder":"","type":"docs","extension":"TXT","preview":"text",**json.loads(row["data"])}
                 for row in records if str(Path(row["path"]).parent)==relative]
    if print_view:
        files = [file for file in files if file["name"] != STATUS_DOCUMENT_NAME and Path(file["name"]).suffix.lower() in PRINT_TEXT_EXTENSIONS]
    files.sort(key=lambda file: (folder_sort_key(file["folder"]), sort_key(Path(file["name"]))))
    counts = {group: sum(file["type"] == group for file in files) for group in [*EXT_GROUPS, "other"]}
    parts = Path(relative).parts
    nodes = []
    event_notes = FolderNotes(order_store())  # Список событий не переносит и не переписывает их прежние файлы.
    for item in directories:
        node = {**folder_node(item), "inactive": is_inactive(relative_path(item), inactive)}
        if status["folderKind"] == "order" and not freza_task and not item.name.startswith("#") and not item.is_symlink():
            record = None
            try:
                registered = order_store().get(node["path"])
                if registered:
                    raise ValueError("Эта папка ещё зарегистрирована как отдельный заказ")
                record = event_notes.read(node["path"])
                node["eventRelevance"] = event_relevance.info(record)
            except (OSError, ValueError) as error:
                try:
                    record = event_notes.get(node["path"])
                except (OSError, ValueError):
                    record = None
                node["eventRelevance"] = event_relevance.info(record, str(error))
        nodes.append(node)
    breadcrumbs = [{"name": DATA_ROOT.name, "path": ""}]
    breadcrumbs.extend({"name": part, "path": Path(*parts[:index + 1]).as_posix()} for index, part in enumerate(parts))
    sketch_files = read_sketches(directories, warnings) if status["folderKind"] == "order" and not freza_task else []
    supplier_color = None
    if work_orders.in_work(relative):
        with order_store().connect() as db:
            if work_orders.supplier_name(relative):
                supplier_color = work_orders.supplier_color(db, relative)
            if status["folderKind"] == "work_root":
                favorites = work_orders.supplier_favorites(db, relative, [node["path"] for node in nodes if node["name"].startswith("#")])
                for node in nodes:
                    if node["name"].startswith("#"):
                        node["supplierColor"] = work_orders.supplier_color(db, node["path"])
                        node["supplierFavorite"] = favorites[unicodedata.normalize("NFC", node["path"])]
                supplier_purchases.remember_sections(db, relative, [node["path"] for node in nodes if node["name"].startswith("#")])
        if status["folderKind"] == "work_root":
            counts = supplier_purchases.SupplierPurchases(order_store()).catalog(inactive=inactive_paths())["counts"]
            for node in nodes:
                name = supplier_purchases.supplier_name(node["path"])
                if name:
                    node["supplierPurchaseName"] = name
                    node["supplierPurchaseCount"] = counts.get(name, 0)
    object_list = None
    work_list = status["folderKind"] == "work_root" or (
        status["folderKind"] in {"supplier_root", "work_section"} and not print_view and not freza_section)
    if status["folderKind"] == "object" or work_list:
        object_error = ""
        try:
            (WorkOrderList(order_store()) if work_list else object_orders.ObjectOrders(order_store())).refresh(relative)
        except (OSError, ValueError) as error:
            object_error = str(error)
        try:
            object_list = listed_work_orders(relative) if work_list else listed_object_orders(relative, show_inactive)
            if object_error:
                object_list["error"] = object_error
        except (OSError, ValueError) as error:
            object_list = {"path": relative, "orders": [], "error": object_error or str(error)}
    return {"name": target.name, "path": relative_path(target), "client": client_name(relative),
            "client_path": client_path(relative),
            "workSupplier": work_orders.supplier_name(relative),
            "workSupplierColor": supplier_color,
            "purchaseSupplier": supplier_purchases.supplier_name(relative),
            "purchaseSupplierPath": supplier_purchases.section_path(relative_path(target)),
            "root": str(DATA_ROOT), "breadcrumbs": breadcrumbs,
            "directories": nodes, "files": files, "sketches": sketch_files,
            "canManageServiceFolders": can_manage_service_folders, "serviceFolders": service_folders,
            "orderFileFolders": [{"name": folder.name, "path": relative_path(folder)} for folder in order_file_folders],
            "objectOrders": object_list,
            "workOrderList": work_list,
            "fileCount": len(files), "folderCount": folder_count,
            "totalSize": sum(file["size"] for file in files), "counts": counts,
            "warnings": warnings, "storage":"database" if DATABASE_ONLY else "legacy", "view": "print" if print_view else "files",
            "frezaSection": freza_section, "frezaTask": freza_task,
            "filesScope": files_scope,
            "plotterFolder": any(plotter.is_cutter(part) for part in parts),
            "upload": file_uploads.options(DATA_ROOT,relative) if files_scope=="folder" and file_uploads.available(DATA_ROOT,relative) else None,
            "newFileName": next_print_name(target) if print_view else "",
            "canCreateObjectFolder": status["folderKind"]=="client",
            "canCreateClientFolder": status["folderKind"] == "root" or (status["catalogGroup"] or {}).get("type") == "clients",
            "canGroupOrdersByYear": status["folderKind"]=="object",
            "canMoveObject": object_move.available(relative_path(target), status["folderKind"]),
            "canCreateOrderFolder": not print_view and (status["folderKind"] in {"object", "supplier_root", "work_root", "work_section", "moneys_section", "reconciliations_root"} or (status["folderKind"]=="year" and order_folders.year_container(DATA_ROOT,relative))),
            "orderFolderTitleOnly": catalog_year,
            "canCreateEventFolder": status["folderKind"] == "order" and not freza_task,
            "canRenameFolder": folder_rename.available(relative_path(target)),
            "canDeleteEvent": event_trash.available(relative_path(target)),
            "hasEventTrash": not freza_task and (work_orders.supplier_order(relative_path(target)) or event_trash.available(relative_path(target))),
            **status}


# Записывает статус через прежнюю файловую ветку совместимости.
# При недопустимом состоянии возбуждает ValueError, OrderConflict.
def save_status(relative, status, note, financial_status=None, todo_items=order_document.UNSET_TODOS,
                purchase_items=order_document.UNSET_TODOS):
    target = editable_status_folder(relative)
    if is_service_folder(relative_path(target)):
        raise ValueError("У служебной папки нет статуса заказа. Сохраните заметку.")
    order_store().require_order_folder(relative_path(target))
    if not isinstance(status, str) or status not in STATUS_LABELS or not isinstance(note, str):
        raise ValueError("Некорректный статус или заметка")
    if financial_status is not None and (not isinstance(financial_status, str) or financial_status not in FINANCIAL_STATUS_LABELS):
        raise ValueError("Некорректный финансовый статус")
    record = order_store().get(relative, include_unregistered=True)
    if record:
        if not record["registered"]:
            raise OrderConflict("Папка убрана из списка заказов. Обновите её и сохраните заметку.")
        raise OrderConflict("Заказ ведётся в базе. Откройте его заново и сохраните карточку целиком.")
    with STATUS_LOCK:
        write_status_document(target, status, note, financial_status, todo_items, purchase_items)


# Сохраняет заметку выбранной папки через предусмотренный формат хранения.
# При недопустимом состоянии возбуждает FolderNoteConflict, ValueError, OrderConflict.
def save_note(relative, note):
    if folder_note_store().get(relative):
        raise FolderNoteConflict("Заметка папки теперь ведётся в базе. Обновите страницу, сохранив введённый текст")
    target = editable_status_folder(relative)
    relative = relative_path(target)
    if not isinstance(note, str) or len(note) > 100_000:
        raise ValueError("Укажите заметку")
    if is_service_folder(relative):
        write_status_document(target, None, note)
        return
    removed = order_store().get(relative, include_unregistered=True)
    if removed and removed["registered"]:
        raise OrderConflict("Заказ ведётся в базе. Откройте карточку заново.")
    if removed and removed["sync_pending"]:
        raise OrderConflict("Карточка ещё сохраняется в папку. Повторите сохранение заметки после выгрузки.")
    with STATUS_LOCK:
        status_document(target)
        record = order_document.load(target, STATUS_LABELS)
        if not removed and record.get("registered") is not False and folder_role(DATA_ROOT, relative)["canRegisterOrder"]:
            raise ValueError("У папки заказа сохраните карточку целиком")
        record["note"] = note
        if record.get("schema", 0) < order_document.FORMAT:
            order_document.archive_current(target)
        order_document.atomic_write(target / STATUS_DOCUMENT_NAME, order_document.render(record, STATUS_LABELS))


# Готовит уменьшенное представление изображения без изменения оригинала.
# Запускает внешний процесс; параметры и ограничения заданы в теле функции.
def image_preview(target):
    if target.suffix.lower() == ".svg":
        return target
    stat = target.stat()
    digest = hashlib.sha256(f"{target}:{stat.st_mtime_ns}:{stat.st_size}".encode()).hexdigest()
    cache = DATA_DIR / "previews"
    preview = cache / f"{digest}.jpg"
    with PREVIEW_LOCKS[int(digest[:8], 16) % len(PREVIEW_LOCKS)], PREVIEW_SLOTS:
        if not preview.exists():
            cache.mkdir(parents=True, exist_ok=True)
            temporary = cache / f"{digest}.tmp.jpg"
            try:
                subprocess.run(["/usr/bin/sips", "-s", "format", "jpeg", "-Z", "1100",
                                str(target), "--out", str(temporary)],
                               check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=30)
                temporary.replace(preview)
            except (OSError, subprocess.SubprocessError):
                temporary.unlink(missing_ok=True)
                if target.suffix.lower() in BROWSER_IMAGES:
                    return target
                raise ValueError("Не удалось создать просмотр. Откройте файл на Mac.")
    return preview


# Получает собранный помощник просмотра PDF.
# При недопустимом состоянии возбуждает ValueError.
def pdf_renderer():
    with PDF_BUILD_LOCK:
        try:
            return native_renderers.build(APP_DIR / "pdf_preview.swift", DATA_DIR, "pdf-renderer", 60)
        except (OSError, subprocess.SubprocessError) as error:
            raise ValueError("Не удалось запустить просмотр PDF. Откройте файл на Mac.") from error


# Вычисляет ключ кеша конкретной версии PDF.
# Возвращает `hashlib.sha256(f'{target}:{stat.st_mtime_ns}:{stat.st_size}'.encode()).hexdigest()`.
def pdf_key(target):
    stat = target.stat()
    return hashlib.sha256(f"{target}:{stat.st_mtime_ns}:{stat.st_size}".encode()).hexdigest()


# Преобразует сбой PDF в сообщение для интерфейса просмотра.
# Возвращает `line.removeprefix('ZIGZAG_PDF_ERROR: ').strip() or fallback`; либо `fallback`.
def pdf_error(stderr, fallback):
    for line in stderr.decode("utf-8", errors="replace").splitlines():
        if line.startswith("ZIGZAG_PDF_ERROR: "):
            return line.removeprefix("ZIGZAG_PDF_ERROR: ").strip() or fallback
    return fallback


# Проверяет источник PDF счёта для общего просмотрщика.
# Возвращает `target`.
def invoice_pdf_target(path, identity):
    # Always authorize through SQLite, even if these immutable bytes are cached.
    body, _ = invoice_store().pdf(path, identity)
    digest = hashlib.sha256(body).hexdigest()
    cache = DATA_DIR / "invoice-previews"
    target = cache / f"{digest}.pdf"
    with PREVIEW_LOCKS[int(digest[:8], 16) % len(PREVIEW_LOCKS)]:
        if not target.exists():
            cache.mkdir(parents=True, exist_ok=True)
            temporary = None
            try:
                with tempfile.NamedTemporaryFile(dir=cache, suffix=".pdf", delete=False) as stream:
                    temporary = Path(stream.name)
                    stream.write(body)
                temporary.replace(target)
            finally:
                if temporary:
                    temporary.unlink(missing_ok=True)
    return target


# Читает число страниц и свойства PDF через ограниченный помощник.
# Запускает внешний процесс; параметры и ограничения заданы в теле функции.
def pdf_info(target):
    if target.suffix.lower() != ".pdf":
        raise ValueError("Выберите PDF")
    key = pdf_key(target)
    if key not in PDF_INFO_CACHE:
        try:
            result = subprocess.run([str(pdf_renderer()), str(target), "info"],
                                    check=True, capture_output=True, timeout=20)
            PDF_INFO_CACHE[key] = json.loads(result.stdout)
        except subprocess.CalledProcessError as error:
            raise ValueError(pdf_error(error.stderr or b"", "Не удалось прочитать PDF. Открой его на Mac."))
        except (OSError, subprocess.TimeoutExpired):
            raise ValueError("Не удалось прочитать PDF. Откройте его на Mac.")
    return PDF_INFO_CACHE[key]


# Возвращает изображение выбранной страницы PDF из кеша или рендера.
# Запускает внешний процесс; параметры и ограничения заданы в теле функции.
def pdf_page(target, page):
    if not 0 <= page < pdf_info(target)["pages"]:
        raise ValueError("Страница не найдена")
    key = pdf_key(target)
    cache = DATA_DIR / "previews"
    preview = cache / f"{key}-page-{page}.jpg"
    with PREVIEW_LOCKS[int(key[:8], 16) % len(PREVIEW_LOCKS)], PREVIEW_SLOTS:
        if not preview.exists():
            cache.mkdir(parents=True, exist_ok=True)
            try:
                subprocess.run([str(pdf_renderer()), str(target), str(page), str(preview)],
                               check=True, capture_output=True, timeout=30)
            except subprocess.CalledProcessError as error:
                preview.unlink(missing_ok=True)
                raise ValueError(pdf_error(error.stderr or b"", "Не удалось показать страницу PDF. Открой его на Mac."))
            except (OSError, subprocess.SubprocessError):
                preview.unlink(missing_ok=True)
                raise ValueError("Не удалось показать страницу PDF. Откройте его на Mac.")
    return preview


# Обслуживает LAN-запросы менеджера и маршрутизирует действия приложения.
# Основные операции: log_message, send_json, send_invoice_pdf, send_invoice_document, send_file; остальные описаны у методов.
class ManagerHandler(BaseHTTPRequestHandler):
    # Проверяет, может ли текущая установка принимать правки.
    # Остановленная копия и переключение блокируют браузер и CalDAV.
    def writes_allowed(self):
        return not HANDOFF_STOP.is_set() and not (DATA_DIR.resolve().parent / '.handoff-parked.json').exists()

    # Собирает хранилище календаря для защищённого обработчика и настроек.
    # Возвращает тот же CalendarEvents, который используется веб-календарём.
    @staticmethod
    def caldav_store():
        return calendar_events.CalendarEvents(order_store())

    # Записывает предусмотренное диагностическое сообщение обработчика.
    # Выполняет локальные проверки или меняет только переданные структуры данных.
    def log_message(self, format, *args):
        return

    # Отправляет JSON с указанным HTTP-статусом и заголовками.
    # Передаёт работу `json.dumps(payload, ensure_ascii=False).encode`, `json.dumps`, `self.send_response`.
    def send_json(self, payload, status=200, head=False):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        if not head:
            self.wfile.write(body)

    # Выдаёт PDF счёта с проверкой владельца и режима запроса.
    # Передаёт работу `self.send_invoice_document`.
    def send_invoice_pdf(self, body, name, head=False, download=False):
        self.send_invoice_document(body, name, 'application/pdf', head=head, download=download)

    # Выдаёт байты вложения счёта с проверкой принадлежности.
    # Передаёт работу `self.send_response`, `self.send_header`, `urllib.parse.quote`.
    def send_invoice_document(self, body, name, mime, head=False, download=False):
        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        disposition = "attachment" if download else "inline"
        self.send_header("Content-Disposition", disposition + "; filename*=UTF-8''" + urllib.parse.quote(name))
        self.end_headers()
        if not head:
            self.wfile.write(body)

    # Передаёт проверенный файл или статический ресурс в HTTP-ответе.
    # При недопустимом состоянии возбуждает FileNotFoundError.
    def send_file(self, target, head=False, download=False, allow_range=False, private=False):
        if not target.is_file():
            raise FileNotFoundError("Файл не найден")
        size = target.stat().st_size
        start, end, partial = 0, size - 1, False
        requested_range = self.headers.get("Range") if allow_range else None
        if requested_range:
            match = re.fullmatch(r"bytes=(\d*)-(\d*)", requested_range)
            if not match or not any(match.groups()):
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{size}")
                self.end_headers()
                return
            first, last = match.groups()
            if first:
                start = int(first)
                end = min(int(last), size - 1) if last else size - 1
            else:
                start = max(0, size - int(last))
            if start >= size or end < start:
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{size}")
                self.end_headers()
                return
            partial = True
        content_type = mimetypes.guess_type(target.name)[0] or "application/octet-stream"
        # User HTML and other active documents are downloads, never app pages.
        if private and content_type in {"text/html", "application/xhtml+xml", "application/javascript", "text/javascript"}:
            download = True
        self.send_response(206 if partial else 200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(max(0, end - start + 1)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "private, max-age=300" if private else "no-cache")
        if private and content_type in {"image/svg+xml", "text/html", "application/xhtml+xml"}:
            self.send_header("Content-Security-Policy", "sandbox")
        disposition = "attachment" if download else "inline"
        self.send_header("Content-Disposition", f"{disposition}; filename*=UTF-8''{urllib.parse.quote(target.name)}")
        if allow_range:
            self.send_header("Accept-Ranges", "bytes")
        if partial:
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.end_headers()
        if head:
            return
        with target.open("rb") as stream:
            stream.seek(start)
            remaining = end - start + 1
            while remaining > 0:
                chunk = stream.read(min(256 * 1024, remaining))
                if not chunk:
                    break
                self.wfile.write(chunk)
                remaining -= len(chunk)

    # Выбирает обработчик GET/HEAD по разобранному маршруту.
    # При недопустимом состоянии возбуждает FileNotFoundError, ValueError.
    def handle_get(self, head=False):
        parsed = urllib.parse.urlparse(self.path)
        query = urllib.parse.parse_qs(parsed.query)
        relative = query.get("path", [""])[0]
        try:
            if parsed.path == "/api/handoff-health" and getattr(self, "remote_access_request", False):
                self.send_json({"status": "ok", "host": socket.gethostname(), "release": RELEASE_ID}, head=head)
            elif parsed.path == "/api/health":
                self.send_json({"status": "ok", "release": RELEASE_ID, "root": str(DATA_ROOT)}, head=head)
            elif parsed.path == remote_access.SETTINGS_PATH:
                remote_access.serve_settings(self, head=head)
            elif parsed.path == "/api/orders":
                self.send_json(listed_orders(), head=head)
            elif parsed.path == "/api/hidden-orders":
                store = order_store()
                result = hidden_orders.listed(store, client_activity_store().inactive_paths(), object_activity_store().inactive_paths())
                self.send_json({**result, "client_colors": client_colors.catalog(store)}, head=head)
            elif parsed.path == "/api/client-color":
                self.send_json(client_colors.read(order_store(), relative), head=head)
            elif parsed.path == "/api/calendar-telegram-settings":
                self.send_json(telegram_calendar.status(DATA_DIR), head=head)
            elif parsed.path == "/api/inbox":
                self.send_json(telegram_inbox.snapshot(order_store(), DATA_DIR), head=head)
            elif parsed.path == "/api/inbox-folder":
                self.send_json(inbox_folder.snapshot(DATA_ROOT), head=head)
            elif parsed.path == "/api/object-orders":
                self.send_json(listed_object_orders(relative, query.get("show_inactive", [""])[0] == "1"), head=head)
            elif parsed.path == "/api/work-orders":
                self.send_json(listed_work_orders(relative), head=head)
            elif parsed.path == "/api/supplier-purchases":
                self.send_json(supplier_purchases.SupplierPurchases(order_store()).read(relative, inactive=inactive_paths()), head=head)
            elif parsed.path == "/api/purchase-suppliers":
                self.send_json(supplier_purchases.SupplierPurchases(order_store()).catalog(inactive=inactive_paths()), head=head)
            elif parsed.path == "/api/work-supplier-favorites":
                self.send_json(work_orders.read_supplier_favorites(order_store(), relative), head=head)
            elif parsed.path == "/api/storage":
                self.send_json(metadata_store().status() if DATABASE_ONLY else {"database_only":False},head=head)
            elif parsed.path == "/api/thumbnail-status":
                self.send_json(thumbnail_store().status(), head=head)
            elif parsed.path in {"/api/thumbnail", "/api/thumbnail-cover"}:
                cover = thumbnail_store().cover(relative) if parsed.path == '/api/thumbnail-cover' else None
                result = thumbnail_store().image(cover['path'] if cover and cover['path'] else relative,
                                                 query.get('v', [''])[0])
                if result is None:
                    self.send_json({'state': 'pending'}, 202, head=head)
                else:
                    body, mime, key = result
                    self.send_response(200)
                    self.send_header('Content-Type', mime)
                    self.send_header('Content-Length', str(len(body)))
                    self.send_header('Cache-Control', 'private, max-age=86400, immutable' if query.get('v') and not cover else 'no-store')
                    self.send_header('X-Content-Type-Options', 'nosniff')
                    self.end_headers()
                    if not head:
                        self.wfile.write(body)
            elif parsed.path == "/api/invoices":
                service = reconciliations.Reconciliations(order_store())
                self.send_json({"items": service.with_links(invoice_store().list(relative)), "trash": service.with_links(invoice_store().list(relative, trashed=True))}, head=head)
            elif parsed.path == '/api/invoice-catalog':
                self.send_json({'items': invoice_store().catalog()}, head=head)
            elif parsed.path in {'/api/invoice-seller', '/api/invoice-products', '/api/invoice-buyers'}:
                self.send_json(invoice_preferences.resource(invoice_store(), parsed.path.rsplit('-', 1)[1]), head=head)
            elif parsed.path == '/api/invoice-buyer-lookup-settings':
                self.send_json(invoice_buyer_lookup.status(DATA_DIR), head=head)
            elif parsed.path == '/api/deadline-highlights':
                self.send_json({**order_deadlines.highlight_settings(order_store()),
                                "week_options": order_deadlines.week_options()}, head=head)
            elif parsed.path == "/api/plotter-settings":
                self.send_json(plotter.settings(order_store()), head=head)
            elif parsed.path == '/api/reconciliations':
                self.send_json({'items': reconciliations.Reconciliations(order_store()).catalog()}, head=head)
            elif parsed.path == '/api/reconciliation':
                self.send_json(reconciliations.Reconciliations(order_store()).get(relative), head=head)
            elif parsed.path == '/api/invoice-folder-candidates':
                self.send_json(invoice_discovery.candidates(invoice_store(), relative), head=head)
            elif parsed.path == "/api/invoice":
                item = invoice_store().get(relative, query.get("id", [""])[0])
                self.send_json(reconciliations.Reconciliations(order_store()).with_links([item])[0], head=head)
            elif parsed.path == "/api/money-budget":
                self.send_json(money_budget.read(order_store(), query.get("id", [""])[0]), head=head)
            elif parsed.path == '/api/invoice-document':
                body, name, mime = invoice_documents.content(invoice_store(), relative, query.get('id', [''])[0], query.get('document_id', [''])[0])
                self.send_invoice_document(body, name, mime, head=head, download=mime == 'application/octet-stream' or query.get('download', [''])[0] == '1')
            elif parsed.path == "/api/invoice-plan-source":
                self.send_json(invoice_store().plan_source(relative, query.get("id", [""])[0]), head=head)
            elif parsed.path in {"/api/invoice-pdf-info", "/api/invoice-pdf-page"}:
                target = invoice_pdf_target(relative, query.get("id", [""])[0])
                if parsed.path == "/api/invoice-pdf-info":
                    self.send_json(pdf_info(target), head=head)
                else:
                    self.send_file(pdf_page(target, int(query.get("page", ["0"])[0])), head=head, private=True)
            elif parsed.path in {"/api/invoice-pdf", "/api/invoice-preview"}:
                identity = query.get("id", [""])[0]
                if parsed.path == "/api/invoice-preview":
                    body, name = invoice_store().preview(relative, identity), "Предпросмотр счёта.pdf"
                else:
                    body, name = invoice_store().pdf(relative, identity)
                self.send_invoice_pdf(body, name, head=head, download=query.get("download", [""])[0] == "1")
            elif parsed.path in {"/api/client-activity", "/api/object-activity"}:
                activity = object_activity_store() if parsed.path == "/api/object-activity" else client_activity_store()
                record = activity.get(relative)
                if not record:
                    raise FileNotFoundError(f"Отметка {activity.entity} не найдена")
                self.send_json(record, head=head)
            elif parsed.path == "/api/mobile-status":
                self.send_json(MobileBridge(order_store()).status(), head=head)
            elif parsed.path == "/api/calendar-event":
                self.send_json(calendar_events.CalendarEvents(order_store()).get(query.get("id", [""])[0]), head=head)
            elif parsed.path == "/api/calendar-sticker":
                self.send_json(calendar_stickers.read(order_store(), query.get("id", [""])[0]), head=head)
            elif parsed.path == "/api/yearly-plan":
                self.send_json(yearly_plan.listed(order_store(), query.get("year", [""])[0]), head=head)
            elif parsed.path == "/api/folder-note":
                record = folder_note_store().get(relative)
                if not record:
                    raise FileNotFoundError("Заметка папки не найдена в базе")
                self.send_json(record, head=head)
            elif parsed.path == "/api/event-relevance":
                self.send_json(folder_note_store().event_relevances(relative), head=head)
            elif parsed.path == "/api/sketch-relevance":
                self.send_json(folder_note_store().sketch_relevances(relative), head=head)
            elif parsed.path == "/api/sketch-preview":
                target = sketch_target(relative)
                preview = sketches.preview(target, DATA_DIR)
                self.send_file(preview, head=head, private=True)
            elif parsed.path == "/api/freza-preview":
                target = freza_preview_target(relative)
                preview = sketches.preview(target, DATA_DIR, read_bytes=icloud_access.read_bytes, allow_bmp=True) if target.suffix.lower() == '.cdr' else image_preview(target)
                self.send_file(preview, head=head, private=True)
            elif parsed.path == "/api/event-folders":
                self.send_json(event_folders.preview(DATA_ROOT, relative, folder_note_store()), head=head)
            elif parsed.path == "/api/order-service-folders":
                self.send_json(order_folders.service_folders(order_store(), relative), head=head)
            elif parsed.path == "/api/nas-settings":
                self.send_json(nas_archive.settings(order_store()), head=head)
            elif parsed.path == "/api/order-nas":
                self.send_json(nas_archive.archive(order_store(), relative), head=head)
            elif parsed.path == "/api/folder-rename":
                self.send_json(folder_rename.preview(order_store(), relative), head=head)
            elif parsed.path == "/api/object-years":
                self.send_json(object_years.preview(order_store(),relative),head=head)
            elif parsed.path == "/api/object-move":
                self.send_json(object_move.preview(order_store(), relative), head=head)
            elif parsed.path == "/api/object-move-status":
                self.send_json(object_move.status(order_store(), query.get("id", [""])[0]), head=head)
            elif parsed.path == "/api/order-archive":
                self.send_json(order_nas_archive.preview(order_store(), relative), head=head)
            elif parsed.path == "/api/order-archive-status":
                self.send_json(order_nas_archive.status(order_store(), query.get("id", [""])[0]), head=head)
            elif parsed.path == "/api/order":
                record = order_store().get(relative)
                if not record:
                    raise FileNotFoundError("Заказ не найден в списке")
                self.send_json({**record, "purchaseSupplierPath": supplier_purchases.section_path(record["path"]),
                                "todoComposition": can_compose_order(DATA_ROOT, record["path"], scan_numbered=False)}, head=head)
            elif parsed.path == "/api/order-todos":
                self.send_json(OrderTodos(order_store()).in_order(relative), head=head)
            elif parsed.path == "/api/order-links":
                self.send_json(OrderLinks(order_store()).read(relative), head=head)
            elif parsed.path == "/api/work-order-links":
                self.send_json(order_store().work_links(relative), head=head)
            elif parsed.path == "/api/tree":
                self.send_json(read_tree(relative, query.get("q", [""])[0], query.get("show_inactive", [""])[0] == "1"), head=head)
            elif parsed.path == "/api/folder":
                self.send_json(read_folder(relative, query.get("show_inactive", [""])[0] == "1"), head=head)
            elif parsed.path == "/api/print-task":
                self.send_json(read_print_task(relative), head=head)
            elif parsed.path == "/api/file-comment":
                target = comment_file(relative)
                self.send_json({"path": relative, "comment_key": file_comments.binding(target),
                                **read_file_comment(target)}, head=head)
            elif parsed.path == "/api/document-relevance":
                self.send_json(document_relevance(relative), head=head)
            elif parsed.path in {"/api/file", "/api/preview", "/api/text", "/api/pdf", "/api/pdf-page", "/api/spreadsheet"}:
                target = safe_path(relative)
                if not target.is_file():
                    raise FileNotFoundError("Файл не найден")
                if parsed.path == "/api/spreadsheet":
                    body = spreadsheet_preview.read_bytes(target)
                    self.send_response(200)
                    self.send_header("Content-Type", "application/octet-stream")
                    self.send_header("Content-Length", str(len(body)))
                    self.send_header("Cache-Control", "no-store")
                    self.send_header("X-Content-Type-Options", "nosniff")
                    self.end_headers()
                    if not head:
                        self.wfile.write(body)
                elif parsed.path == "/api/pdf":
                    self.send_json(pdf_info(target), head=head)
                elif parsed.path == "/api/pdf-page":
                    self.send_file(pdf_page(target, int(query.get("page", ["0"])[0])), head=head, private=True)
                elif parsed.path == "/api/text":
                    if target.suffix.lower() not in TEXT_EXTENSIONS:
                        raise ValueError("Текстовый просмотр недоступен")
                    with target.open("rb") as stream:
                        body = stream.read(128 * 1024 + 1)
                    self.send_json({"text": body[:128 * 1024].decode("utf-8", errors="replace"),
                                    "truncated": len(body) > 128 * 1024}, head=head)
                else:
                    if parsed.path == "/api/preview":
                        if preview_kind(target) != "image":
                            raise ValueError("Просмотр изображения недоступен")
                        target = image_preview(target)
                    self.send_file(target, head=head, download=query.get("download") == ["1"], allow_range=True, private=True)
            elif parsed.path.startswith("/api/"):
                self.send_json({"error": "Неизвестный запрос"}, 404, head=head)
            else:
                relative_static = urllib.parse.unquote(parsed.path).lstrip("/") or "index.html"
                target = (STATIC_DIR / relative_static).resolve()
                if STATIC_DIR not in target.parents:
                    raise FileNotFoundError("Страница не найдена")
                self.send_file(target, head=head)
        except (FileNotFoundError, NotADirectoryError) as error:
            self.send_json({"error": str(error)}, 404, head=head)
        except (ValueError, configparser.Error) as error:
            self.send_json({"error": str(error)}, 400, head=head)
        except PermissionError:
            self.send_json({"error": "Нет доступа к папке или файлу"}, 403, head=head)
        except (BrokenPipeError, ConnectionResetError):
            pass
        except OSError as error:
            self.send_json({"error": f"Не удалось прочитать данные: {error}"}, 500, head=head)
        except sqlite3.Error:
            self.send_json({'error': 'Локальная база временно недоступна'}, 503, head=head)

    # Обслуживает GET через проверки и маршрутизацию текущего обработчика.
    # Передаёт работу `self.handle_get`.
    def do_GET(self):
        self.handle_get()

    # Обслуживает HEAD с теми же ограничениями доступа, что GET.
    # Передаёт работу `self.handle_get`.
    def do_HEAD(self):
        self.handle_get(head=True)

    # Принимает загрузку файла с привязкой к открытой папке.
    # При недопустимом состоянии возбуждает ValueError.
    def receive_upload(self):
        self.close_connection = True
        try:
            if self.headers.get('X-Manager-Upload') != '1' or self.headers.get_content_type() != 'application/octet-stream':
                self.send_json({'error':'Загрузка доступна через кнопку «Добавить файлы»'},403)
                return
            origin = self.headers.get('Origin')
            if origin and urllib.parse.urlsplit(origin).netloc != self.headers.get('Host'):
                self.send_json({'error':'Загрузка с другой страницы запрещена'},403)
                return
            lengths = self.headers.get_all('Content-Length') or []
            if self.headers.get('Transfer-Encoding') or len(lengths)!=1 or not re.fullmatch(r'[0-9]+',lengths[0]):
                raise ValueError('Не указан размер файла')
            query = urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query,keep_blank_values=True)
            if any(len(query.get(key,[]))!=1 for key in ('path','name','token')):
                raise ValueError('Не указана папка или имя файла')
            self.connection.settimeout(60)
            saved = file_uploads.receive(order_store(),query['path'][0],query['token'][0],query['name'][0],self.rfile,int(lengths[0]))
            self.send_json(saved,201)
        except file_uploads.UploadTooLarge as error:
            self.send_json({'error':str(error)},413)
        except file_uploads.UploadBusy as error:
            self.send_json({'error':str(error)},429)
        except (file_uploads.UploadConflict,EventRenamePending) as error:
            self.send_json({'error':str(error)},409)
        except FileNotFoundError as error:
            self.send_json({'error':str(error)},404)
        except ValueError as error:
            self.send_json({'error':str(error)},400)
        except (BrokenPipeError,ConnectionResetError):
            return
        except sqlite3.Error:
            self.send_json({'error':'Рабочая база сейчас занята или недоступна. Повтори загрузку позже'},500)
        except OSError as error:
            self.send_json({'error':'Не удалось сохранить файл: '+str(error)},500)

    # Проверяет общий снимок календаря перед подтверждённой отправкой боту.
    # Добавляет задачи и стикеры за период загруженного PNG под общей блокировкой отправки.
    def receive_calendar_telegram(self):
        self.close_connection = True
        acquired = False
        try:
            origin = self.headers.get('Origin')
            paired = self.headers.get_content_type() == 'application/octet-stream'
            if (self.headers.get('X-Manager-Calendar') != '1' or self.headers.get_content_type() not in {'image/png', 'application/octet-stream'}
                    or (origin and urllib.parse.urlsplit(origin).netloc != self.headers.get('Host'))):
                self.send_json({'error': 'Отправляй календарь кнопкой «В Telegram»'}, 403)
                return
            lengths = self.headers.get_all('Content-Length') or []
            if self.headers.get('Transfer-Encoding') or len(lengths) != 1 or not re.fullmatch(r'[0-9]+', lengths[0]):
                raise ValueError('Не указан размер снимка')
            length = int(lengths[0])
            if not (66 if paired else 33) <= length <= telegram_calendar.MAX_IMAGE_BYTES * (2 if paired else 1):
                self.send_json({'error': 'Каждый снимок должен быть в формате PNG, до 10 МБ'}, 413)
                return
            query = urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query)
            if len(query.get('start', [])) != 1:
                raise ValueError('Не указана текущая неделя календаря')
            if paired:
                sizes = self.headers.get_all('X-Manager-Calendar-Overview-Bytes') or []
                if len(sizes) != 1 or not re.fullmatch(r'[0-9]+', sizes[0]) or len(query.get('today', [])) != 1:
                    raise ValueError('Не указаны размер общего снимка и сегодняшняя дата')
                overview_size = int(sizes[0])
                if not (33 <= overview_size <= telegram_calendar.MAX_IMAGE_BYTES and 33 <= length - overview_size <= telegram_calendar.MAX_IMAGE_BYTES):
                    raise ValueError('Некорректные размеры снимков календаря')
            acquired = telegram_calendar.SEND_LOCK.acquire(blocking=False)
            if not acquired:
                self.send_json({'error': 'Календарь уже отправляется. Дождись завершения'}, 429)
                return
            self.connection.settimeout(30)
            image = self.rfile.read(length)
            if len(image) != length:
                raise ValueError('Снимок передан не полностью')
            if paired:
                # An already open page may still upload two images. Send only its overview.
                image = image[:overview_size]
            start = query['start'][0]
            through = query.get('through')
            if through is not None and len(through) != 1:
                raise ValueError('Некорректный период календаря')
            telegram_calendar.validate_image(image)
            # No new database, files or cloud scans just to send a calendar.
            end = through[0] if through else None
            options = {'through': end} if through else {}
            if order_store().database.exists():
                snapshot = listed_orders()
                if todo_text := calendar_todos.digest(snapshot, start, end):
                    options['todo_text'] = todo_text
                if sticker_text := calendar_stickers.digest(snapshot, start, end):
                    options['sticker_text'] = sticker_text
            self.send_json(telegram_calendar.send(image, start, DATA_DIR, **options))
        except telegram_calendar.TelegramError as error:
            self.send_json({'error': str(error)}, 502)
        except sqlite3.Error:
            self.send_json({'error': 'Не удалось прочитать задачи и стикеры. Снимок не отправлен, попробуй позже'}, 503)
        except ValueError as error:
            self.send_json({'error': str(error)}, 400)
        except (BrokenPipeError, ConnectionResetError):
            pass
        except OSError:
            self.send_json({'error': 'Нет подтверждения отправки. Проверь Telegram перед повтором'}, 502)
        finally:
            if acquired:
                telegram_calendar.SEND_LOCK.release()

    # Обрабатывает проверку и сохранение настроек Telegram.
    # При недопустимом состоянии возбуждает ValueError.
    def receive_telegram_settings(self):
        self.close_connection = True
        acquired = False
        try:
            origin = self.headers.get('Origin')
            if (self.headers.get('X-Manager-Calendar') != '1' or self.headers.get_content_type() != 'application/json'
                    or (origin and urllib.parse.urlsplit(origin).netloc != self.headers.get('Host'))):
                self.send_json({'error': 'Подключай бота через настройку Telegram менеджера'}, 403)
                return
            lengths = self.headers.get_all('Content-Length') or []
            if self.headers.get('Transfer-Encoding') or len(lengths) != 1 or not re.fullmatch(r'[0-9]+', lengths[0]):
                raise ValueError('Не указан размер запроса')
            length = int(lengths[0])
            if not 1 <= length <= 8192:
                raise ValueError('Слишком большой запрос настройки Telegram')
            acquired = telegram_calendar.SEND_LOCK.acquire(blocking=False)
            if not acquired:
                self.send_json({'error': 'Telegram сейчас занят. Дождись завершения запроса'}, 409)
                return
            self.connection.settimeout(30)
            payload = json.loads(self.rfile.read(length))
            if not isinstance(payload, dict):
                raise ValueError('Некорректный запрос настройки Telegram')
            self.send_json(telegram_calendar.configure(payload, DATA_DIR))
        except telegram_calendar.TelegramError as error:
            self.send_json({'error': str(error)}, 502)
        except (ValueError, UnicodeDecodeError):
            self.send_json({'error': 'Проверь токен нового бота и выбранный личный чат'}, 400)
        except configparser.Error:
            self.send_json({'error': 'Неизвестный формат настроек Telegram. Исходный файл сохранён'}, 400)
        except (BrokenPipeError, ConnectionResetError):
            pass
        except OSError:
            self.send_json({'error': 'Не удалось подключить Telegram. Введённые данные остались в форме'}, 502)
        finally:
            if acquired:
                telegram_calendar.SEND_LOCK.release()

    # Проверяет и маршрутизирует запрос изменения данных текущего обработчика.
    # Запускает внешний процесс; параметры и ограничения заданы в теле функции.
    def do_POST(self):
        if not self.writes_allowed():
            self.send_json({"error": "Менеджер переключается на другой компьютер. Проверь сохранение после переключения."}, 503)
            return
        if urllib.parse.urlsplit(self.path).path == remote_access.PASSWORD_PATH:
            remote_access.serve_password_change(self)
            return
        if urllib.parse.urlsplit(self.path).path == caldav.SETTINGS:
            remote_access.serve_caldav_settings(self)
            return
        if urllib.parse.urlsplit(self.path).path == '/api/calendar-telegram-settings':
            self.receive_telegram_settings()
            return
        if urllib.parse.urlsplit(self.path).path == '/api/calendar-telegram':
            self.receive_calendar_telegram()
            return
        if urllib.parse.urlsplit(self.path).path == '/api/file-upload':
            self.receive_upload()
            return
        try:
            route = urllib.parse.urlparse(self.path).path
            if route in {'/api/invoice-upload', '/api/invoice-document-upload', '/api/invoice-folder-attach'}:
                origin = self.headers.get('Origin')
                if self.headers.get_content_type() != 'application/json' or (origin and urllib.parse.urlsplit(origin).netloc != self.headers.get('Host')):
                    raise ValueError('Прикрепляй документы через форму в строке счёта')
            length = int(self.headers.get("Content-Length", "0"))
            if route == '/api/invoice-seller':
                limit = invoice_preferences.SELLER_REQUEST_LIMIT
            elif route in {'/api/invoice-buyer-lookup', '/api/invoice-buyer-lookup-settings'}:
                limit = 4096
            elif route in {'/api/invoice-upload', '/api/invoice-document-upload'}:
                limit = invoices.EXTERNAL_REQUEST_LIMIT
            else:
                limit = 1024 * 1024 if route in {"/api/file-comment", "/api/order-save", "/api/status", "/api/reconciliation-save"} else 256 * 1024
            if length < 0 or length > limit:
                raise ValueError("Слишком большой запрос")
            payload = json.loads(self.rfile.read(length).decode("utf-8") or "{}")
            if not isinstance(payload, dict):
                raise ValueError("Некорректный запрос")
            if route in {'/api/invoice-seller', '/api/invoice-products', '/api/invoice-buyers',
                         '/api/invoice-buyer-lookup', '/api/invoice-buyer-lookup-settings'}:
                origin = self.headers.get('Origin')
                if (self.headers.get('X-Manager-Invoice-Preferences') != '1' or self.headers.get_content_type() != 'application/json'
                        or (origin and urllib.parse.urlsplit(origin).netloc != self.headers.get('Host'))):
                    self.send_json({'error': 'Изменяй реквизиты и справочники через страницу Менеджера'}, 403)
                    return
                if route == '/api/invoice-buyer-lookup':
                    self.send_json(invoice_buyer_lookup.lookup(DATA_DIR, payload))
                elif route == '/api/invoice-buyer-lookup-settings':
                    self.send_json(invoice_buyer_lookup.configure(DATA_DIR, payload))
                else:
                    self.send_json(invoice_preferences.resource(invoice_store(), route.rsplit('-', 1)[1], payload))
                return
            if route == '/api/deadline-highlights':
                origin = self.headers.get('Origin')
                if (self.headers.get('X-Manager-Deadline-Highlights') != '1' or self.headers.get_content_type() != 'application/json'
                        or (origin and urllib.parse.urlsplit(origin).netloc != self.headers.get('Host'))):
                    self.send_json({'error': 'Изменяй жёлтую полосу через настройки менеджера'}, 403)
                    return
                self.send_json(order_deadlines.highlight_settings(order_store(), payload))
                return
            if route in {"/api/plotter-settings", "/api/plotter-convert"}:
                origin = self.headers.get("Origin")
                if (self.headers.get("X-Manager-Plotter") != "1" or self.headers.get_content_type() != "application/json"
                        or (origin and urllib.parse.urlsplit(origin).netloc != self.headers.get("Host"))):
                    self.send_json({"error": "Открой настройки плоттера или папку # cutter в Менеджере"}, 403)
                    return
                if route == "/api/plotter-convert":
                    self.send_json(plotter.save_conversion(order_store(), payload), 201)
                else:
                    self.send_json(plotter.settings(order_store(), payload))
                return
            if route in {"/api/nas-settings", "/api/order-nas", "/api/order-nas-open"}:
                origin = self.headers.get("Origin")
                if (self.headers.get("X-Manager-Nas") != "1" or self.headers.get_content_type() != "application/json"
                        or (origin and urllib.parse.urlsplit(origin).netloc != self.headers.get("Host"))):
                    self.send_json({"error": "Открой настройки NAS или заказ в Менеджере"}, 403)
                    return
                store = order_store()
                if route == "/api/nas-settings":
                    self.send_json(nas_archive.settings(store, payload))
                elif route == "/api/order-nas-open":
                    nas_archive.archive(store, payload.get("path"), open_finder=True)
                    self.send_json({"ok": True})
                else:
                    self.send_json(nas_archive.archive(store, payload.get("path"), payload))
                return
            if route in {'/api/reconciliation-save', '/api/invoice-reconciliation'}:
                origin = self.headers.get('Origin')
                if (self.headers.get('X-Manager-Reconciliations') != '1' or self.headers.get_content_type() != 'application/json'
                        or (origin and urllib.parse.urlsplit(origin).netloc != self.headers.get('Host'))):
                    self.send_json({'error': 'Изменяй сверки через страницу менеджера'}, 403)
                    return
                service = reconciliations.Reconciliations(order_store())
                self.send_json(service.save(payload) if route.endswith('-save') else service.assign(invoice_store(), payload))
                return
            reconciliation_path = payload.get('path', '') or ''
            if in_reconciliations(reconciliation_path, legacy=True) and (
                    (route.startswith('/api/order-') and route != '/api/order-folder-create') or
                    (route in {'/api/folder-note-save', '/api/status', '/api/note'} and len(Path(reconciliation_path).parts) == 3)):
                raise ValueError('Сверка не является заказом; открой её новую карточку')
            if route in {'/api/inbox-complete', '/api/inbox-remove', '/api/inbox-restore'}:
                origin = self.headers.get('Origin')
                if (self.headers.get('X-Manager-Inbox') != '1' or self.headers.get_content_type() != 'application/json'
                        or (origin and urllib.parse.urlsplit(origin).netloc != self.headers.get('Host'))):
                    self.send_json({'error': 'Изменяй задачи через Inbox менеджера'}, 403)
                    return
                result = (telegram_inbox.complete(order_store(), payload) if route == '/api/inbox-complete'
                          else telegram_inbox.set_deleted(order_store(), payload, route == '/api/inbox-remove'))
                self.send_json(result)
                return
            if route == '/api/thumbnails':
                folders = payload.get('folders', [])
                if not isinstance(folders, list) or len(folders) > 120:
                    raise ValueError('Запроси не больше 120 обложек')
                self.send_json({'items': thumbnail_store().items(payload.get('paths', [])),
                                'covers': {path: thumbnail_store().cover(path) for path in folders}})
                return
            elif route == "/api/invoice-create":
                self.send_json(invoice_store().create(payload), 201)
                return
            elif route == '/api/invoice-plan':
                self.send_json(invoice_store().plan(payload), 200 if 'revision' in payload else 201)
                return
            elif route == '/api/invoice-plan-calendar-move':
                self.send_json(invoice_store().move_calendar_plan(payload))
                return
            elif route == '/api/calendar-payment-remove':
                self.send_json(invoice_store().remove(payload, calendar_only=True))
                return
            elif route == '/api/calendar-payment-restore':
                self.send_json(invoice_store().restore(payload, calendar_only=True))
                return
            elif route == '/api/invoice-upload':
                self.send_json(invoice_store().upload(payload), 201)
                schedule_order_sync()
                return
            elif route == '/api/invoice-folder-attach':
                self.send_json(invoice_discovery.attach(invoice_store(), payload), 201)
                return
            elif route == '/api/invoice-document-upload':
                self.send_json(invoice_documents.upload(invoice_store(), payload), 201)
                schedule_order_sync()
                return
            elif route in {'/api/invoice-document-remove', '/api/invoice-document-restore'}:
                self.send_json(invoice_documents.set_deleted(invoice_store(), payload, route.endswith('-remove')))
                schedule_order_sync()
                return
            elif route == '/api/invoice-comment':
                self.send_json(invoice_store().save_comment(payload))
                return
            elif route == '/api/invoice-list-status':
                self.send_json(invoice_store().save_list_status(payload))
                return
            elif route == '/api/invoice-remove':
                self.send_json(invoice_store().remove(payload))
                schedule_order_sync()
                return
            elif route == '/api/invoice-restore':
                self.send_json(invoice_store().restore(payload))
                schedule_order_sync()
                return
            elif route == "/api/invoice-save":
                self.send_json(invoice_store().save(payload))
                return
            elif route in {"/api/invoice-preview", "/api/invoice-revise"}:
                origin = self.headers.get('Origin')
                if (self.headers.get_content_type() != 'application/json'
                        or (origin and urllib.parse.urlsplit(origin).netloc != self.headers.get('Host'))):
                    self.send_json({"error": "Открой редактор счёта на странице менеджера"}, 403)
                    return
                if route == "/api/invoice-preview":
                    self.send_invoice_pdf(invoice_store().preview_revision(payload), "Предпросмотр счёта.pdf")
                else:
                    self.send_json(invoice_store().revise(payload))
                    schedule_order_sync()
                return
            elif route == "/api/invoice-issue":
                record = invoice_store().issue(payload)
                self.send_json(record)
                schedule_order_sync()
                return
            elif route == "/api/order-service-folders":
                origin = self.headers.get('Origin')
                if (self.headers.get_content_type() != 'application/json'
                        or (origin and urllib.parse.urlsplit(origin).netloc != self.headers.get('Host'))):
                    self.send_json({"error": "Изменяй служебные папки в карточке заказа"}, 403)
                    return
                self.send_json(order_folders.service_folders(order_store(), payload.get("path"), payload))
                schedule_todo_refresh(payload["path"])
                return
            elif route in {"/api/catalog-group-type", "/api/client-folder-create"}:
                origin = self.headers.get("Origin")
                if (self.headers.get_content_type() != "application/json"
                        or (origin and urllib.parse.urlsplit(origin).netloc != self.headers.get("Host"))):
                    self.send_json({"error": "Используй страницу Менеджера для работы с группами"}, 403)
                    return
                store = order_store()
                with order_folders.LOCK:
                    if route == "/api/catalog-group-type":
                        guard_database(store.database, payload.get("path"), include_children=True)
                        self.send_json(catalog_groups.save(store, payload))
                    else:
                        self.send_json(order_folders.create_client(store, payload.get("path"), payload.get("title")), 201)
                return
            elif route == "/api/order-folder-create":
                store = order_store()
                guard_database(store.database, payload.get("path", ""), include_children=True)
                try:
                    with order_folders.LOCK:
                        created = order_folders.create(DATA_ROOT, payload.get("path"), payload.get("date"), payload.get("title"), store=store)
                finally:
                    METADATA_REFRESH.set()
                self.send_json(created, 201)
                schedule_order_sync()
                schedule_todo_refresh()
                return
            elif route == "/api/object-folder-create":
                guard_database(order_store().database,payload.get('path',''),include_children=True)
                self.send_json(order_folders.create_object(DATA_ROOT,payload.get('path'),payload.get('title')),201)
                return
            elif route == "/api/object-years":
                with RUN_LOCK, file_comments.LOCK, PRINT_LOCK, STATUS_LOCK:
                    result = object_years.group(order_store(),payload)
                self.send_json(result)
                schedule_order_sync()
                schedule_todo_refresh()
                return
            elif route == "/api/object-move":
                origin = self.headers.get("Origin")
                if (self.headers.get("X-Manager-Object-Move") != "1" or self.headers.get_content_type() != "application/json"
                        or (origin and urllib.parse.urlsplit(origin).netloc != self.headers.get("Host"))):
                    self.send_json({"error": "Запускай перенос из формы объекта"}, 403)
                    return
                self.send_json(object_move.start(order_store(), payload, object_move_locks, refresh_after_object_move), 202)
                return
            elif route == "/api/order-archive":
                origin = self.headers.get("Origin")
                if (self.headers.get("X-Manager-Order-Archive") != "1" or self.headers.get_content_type() != "application/json"
                        or (origin and urllib.parse.urlsplit(origin).netloc != self.headers.get("Host"))):
                    self.send_json({"error": "Подтверди архивацию из карточки заказа"}, 403)
                    return
                self.send_json(order_nas_archive.start(order_store(), payload, object_move_locks, refresh_after_object_move), 202)
                return
            elif route == "/api/event-folder-create":
                guard_database(order_store().database, payload.get("path", ""), include_children=True)
                self.send_json(event_folders.create(DATA_ROOT, payload, folder_note_store()), 201)
                return
            elif route == "/api/folder-rename":
                with RUN_LOCK, file_comments.LOCK, PRINT_LOCK, STATUS_LOCK:
                    result = folder_rename.rename(order_store(), payload)
                self.send_json(result)
                schedule_order_sync()
                schedule_todo_refresh()
                return
            elif route == "/api/event-folders-rename":
                with file_comments.LOCK:
                    self.send_json(event_folders.rename(folder_note_store(), payload))
                schedule_todo_refresh()
                return
            elif route == "/api/folder-note-save":
                record = folder_note_store().save(payload)
                self.send_json(record)
                schedule_order_sync()
                return
            elif route == "/api/event-relevance":
                record = folder_note_store().save_relevance(payload)
                schedule_order_sync()
                self.send_json(event_relevance.info(record))
                return
            elif route == "/api/sketch-relevance":
                record = folder_note_store().save_sketch_relevance(payload)
                schedule_order_sync()
                self.send_json({"path": payload["path"], "key": payload["key"], "folder": record["path"], "status": sketches.group_info(record)})
                return
            elif route == "/api/sketch-open":
                if not isinstance(payload.get("key"), str):
                    raise ValueError("Открой страницу эскиза заново")
                with file_comments.LOCK:
                    target = sketch_target(payload.get("path", ""), payload["key"])
                    sketches.open_corel(target)
                self.send_json({"ok": True})
                return
            elif route == "/api/order-add":
                relative = payload.get("path", "")
                target = editable_status_folder(relative)
                relative = relative_path(target)
                store = order_store()
                store.path(relative)
                store.require_order_folder(relative)
                order_creation.retry_one(store, relative)
                if not store.get(relative):
                    fallback = folder_status(target, directory_children(target))
                    store.import_folder(relative, fallback)
                self.send_json(store.get(relative), 201)
                schedule_order_sync()
                schedule_todo_refresh()
                return
            elif route == "/api/mobile-sync":
                bridge = MobileBridge(order_store())
                if "enabled" in payload:
                    bridge.configure(payload["enabled"])
                schedule_mobile_sync()
                self.send_json(bridge.status(), 202)
                return
            elif route == "/api/order-save":
                record = order_store().save(payload)
                self.send_json(record)
                schedule_order_sync()
                return
            elif route == "/api/supplier-purchase-done":
                self.send_json(supplier_purchases.SupplierPurchases(order_store()).save(payload, inactive=inactive_paths()))
                schedule_order_sync()
                return
            elif route == "/api/supplier-purchase-text":
                origin = self.headers.get("Origin")
                if (self.headers.get_content_type() != "application/json"
                        or (origin and urllib.parse.urlsplit(origin).netloc != self.headers.get("Host"))):
                    self.send_json({"error": "Изменяй закупки через страницу поставщика"}, 403)
                    return
                self.send_json(supplier_purchases.SupplierPurchases(order_store()).edit(payload, inactive=inactive_paths()))
                schedule_order_sync()
                return
            elif route == "/api/order-favorite":
                record = order_store().save_favorite(payload)
                self.send_json(record)
                schedule_order_sync()
                return
            elif route == "/api/order-links":
                self.send_json(OrderLinks(order_store()).save(payload))
                schedule_order_sync()
                return
            elif route == "/api/order-flag":
                record = order_store().save_flag(payload)
                self.send_json(record)
                schedule_order_sync()
                return
            elif route == "/api/order-blue-plus":
                record = order_store().save_blue_plus(payload)
                self.send_json(record)
                schedule_order_sync()
                return
            elif route == "/api/order-dollar":
                record = order_store().save_dollar(payload)
                self.send_json(record)
                schedule_order_sync()
                return
            elif route == "/api/order-focus":
                self.send_json(order_store().save_out_of_focus(payload))
                return
            elif route == "/api/order-status":
                record = order_store().save_status(payload)
                self.send_json(record)
                schedule_order_sync()
                return
            elif route == "/api/order-supplier-status":
                record = order_store().save_supplier_status(payload)
                self.send_json(record)
                schedule_order_sync()
                return
            elif route == "/api/order-deadline-week":
                record = order_store().save_deadline_week(payload)
                self.send_json(record)
                schedule_order_sync()
                return
            elif route == "/api/order-calendar-compact":
                self.send_json(order_store().save_calendar_compact(payload))
                schedule_order_sync()
                return
            elif route == "/api/order-deadline-comment":
                record = order_store().save_deadline_comment(payload)
                self.send_json(record)
                schedule_order_sync()
                return
            elif route == "/api/calendar-event":
                self.send_json(calendar_events.CalendarEvents(order_store()).save(payload))
                return
            elif route == "/api/calendar-sticker":
                self.send_json(calendar_stickers.save(order_store(), payload))
                return
            elif route == "/api/yearly-plan":
                origin = self.headers.get("Origin")
                if self.headers.get_content_type() != "application/json" or (origin and urllib.parse.urlsplit(origin).netloc != self.headers.get("Host")):
                    self.send_json({"error": "Изменяй план через страницу Менеджера"}, 403)
                    return
                self.send_json(yearly_plan.save(order_store(), payload))
                return
            elif route == "/api/money-budget":
                self.send_json(money_budget.save(order_store(), payload))
                return
            elif route == "/api/money-credit":
                origin = self.headers.get("Origin")
                if self.headers.get_content_type() != "application/json" or (origin and urllib.parse.urlsplit(origin).netloc != self.headers.get("Host")):
                    self.send_json({"error": "Изменяй кредиты через страницу Менеджера"}, 403)
                    return
                self.send_json(money_budget.save_credit(order_store(), payload))
                return
            elif route == "/api/money-budget-calendar-completed":
                self.send_json(money_budget.set_completed(order_store(), payload))
                return
            elif route == "/api/money-budget-calendar-occurrence":
                self.send_json(money_budget.set_occurrence(order_store(), payload))
                return
            elif route in ('/api/calendar-event-remove', '/api/calendar-event-restore'):
                self.send_json(calendar_events.CalendarEvents(order_store()).set_deleted(payload, route.endswith('-remove')))
                return
            elif route in ('/api/order-calendar-event-remove', '/api/order-calendar-event-restore'):
                operation = order_store().remove_calendar_event if route.endswith('-remove') else order_store().restore_calendar_event
                self.send_json(operation(payload))
                return
            elif route == "/api/calendar-color":
                self.send_json(calendar_events.CalendarEvents(order_store()).color(payload))
                return
            elif route == "/api/order-calendar-color":
                self.send_json(order_store().save_calendar_color(payload))
                return
            elif route == "/api/calendar-move":
                self.send_json(calendar_events.CalendarEvents(order_store()).move(payload))
                return
            elif route == "/api/order-calendar-inactive":
                self.send_json(order_store().save_calendar_inactive(payload))
                return
            elif route == "/api/order-calendar-completed":
                self.send_json(order_store().save_calendar_completed(payload))
                return
            elif route == "/api/calendar-completed":
                self.send_json(calendar_events.CalendarEvents(order_store()).set_completed(payload))
                return
            elif route == "/api/invoice-plan-calendar-completed":
                self.send_json(invoice_store().save_plan_calendar_completed(payload))
                return
            elif route == "/api/order-calendar-trip":
                self.send_json(order_store().save_calendar_trip(payload))
                return
            elif route == "/api/order-calendar-watch-todos":
                self.send_json(order_store().save_calendar_watch_todos(payload))
                return
            elif route == "/api/invoice-plan-calendar-watch-todos":
                self.send_json(invoice_store().save_plan_calendar_watch_todos(payload))
                return
            elif route == "/api/calendar-trip":
                self.send_json(calendar_events.CalendarEvents(order_store()).set_trip(payload))
                return
            elif route == "/api/invoice-plan-calendar-trip":
                self.send_json(invoice_store().save_plan_calendar_trip(payload))
                return
            elif route == "/api/order-calendar-important":
                self.send_json(order_store().save_calendar_important(payload))
                return
            elif route == "/api/calendar-important":
                self.send_json(calendar_events.CalendarEvents(order_store()).set_important(payload))
                return
            elif route == "/api/invoice-plan-calendar-important":
                self.send_json(invoice_store().save_plan_calendar_important(payload))
                return
            elif route == "/api/calendar-inactive":
                self.send_json(calendar_events.CalendarEvents(order_store()).set_inactive(payload))
                return
            elif route == "/api/invoice-plan-calendar-inactive":
                self.send_json(invoice_store().save_plan_calendar_inactive(payload))
                return
            elif route == "/api/invoice-plan-calendar-carryover":
                self.send_json(invoice_store().save_plan_calendar_carryover(payload))
                return
            elif route == "/api/invoice-plan-calendar-notified":
                self.send_json(invoice_store().save_plan_calendar_notified(payload))
                return
            elif route == "/api/order-calendar-event":
                record = order_store().save_calendar_event(payload)
                self.send_json(record)
                schedule_order_sync()
                return
            elif route == "/api/order-calendar-move":
                record = order_store().move_calendar_event(payload)
                self.send_json(record)
                schedule_order_sync()
                return
            elif route == "/api/client-color":
                origin = self.headers.get("Origin")
                if (self.headers.get_content_type() != "application/json"
                        or (origin and urllib.parse.urlsplit(origin).netloc != self.headers.get("Host"))):
                    self.send_json({"error": "Выбирай цвет через карточку клиента"}, 403)
                    return
                self.send_json(client_colors.save(order_store(), payload))
                return
            elif route == "/api/work-supplier-favorite":
                self.send_json(work_orders.save_supplier_favorite(order_store(), payload))
                return
            elif route == "/api/work-order-links":
                self.send_json(order_store().save_work_links(payload))
                schedule_order_sync()
                return
            elif route in {"/api/client-activity", "/api/client-activity-file", "/api/object-activity", "/api/object-activity-file"}:
                activity = object_activity_store() if route.startswith("/api/object-") else client_activity_store()
                record = activity.accept_file(payload) if route.endswith("-file") else activity.save(payload)
                self.send_json(record)
                schedule_order_sync()
                return
            elif route == "/api/order-remove":
                record = order_store().remove(payload)
                if DATABASE_ONLY:
                    record["folderNote"] = folder_note_store().get(record["path"])
                self.send_json(record)
                schedule_order_sync()
                return
            elif route == "/api/orders-discover":
                self.send_json(discover_orders(), 202)
                return
            elif route == "/api/orders-sync":
                schedule_order_sync()
                if DATABASE_ONLY:
                    METADATA_REFRESH.set()
                self.send_json({"ok": True})
                return
            elif route == "/api/clients-refresh":
                client_activity_store().refresh()
                object_activity_store().refresh()
                self.send_json({"ok": True})
                return
            elif route == "/api/todos-refresh":
                relative = payload.get("path")
                if relative:
                    relative = order_store().path(relative)
                schedule_todo_refresh(relative) if relative else schedule_todo_refresh()
                self.send_json({"ok": True}, 202)
                return
            elif route == "/api/print-create":
                self.send_json(create_print_task(payload.get("path", ""), payload.get("link", ""), payload.get("description", ""), payload.get("title", "")), 201)
                return
            elif route == "/api/print-save":
                self.send_json(save_print_task(payload.get("path", ""), payload.get("link", ""), payload.get("description", ""), payload.get("revision"), payload.get("title")))
                return
            elif route == "/api/print-publish":
                with PRINT_LOCK:
                    task = read_print_task(payload.get("path",""))
                    if payload.get("revision")!=task["revision"]:
                        raise PrintConflict("Задание изменилось. Открой актуальную версию перед выпуском")
                    filename = "Задание - "+datetime.now(ZoneInfo("Europe/Moscow")).strftime("%Y-%m-%d")+" - "+hashlib.sha256((task["path"]+task["revision"]).encode()).hexdigest()[:10]+".txt"
                    result = metadata_store().publish(task["path"],task["revision"],DATA_ROOT/Path(task["path"]).parent,filename,compose_print_text(task["link"],task["description"],task["title"]).encode())
                self.send_json(result,202)
                schedule_order_sync()
                return
            elif route == "/api/file-comment":
                relative = payload.get("path", "")
                with file_comments.LOCK:
                    target = comment_file(relative)
                    key = file_comments.binding(target)
                    if not payload.get("comment_key"):
                        raise FileCommentConflict("Страница устарела. Скопируйте несохранённый комментарий и обновите страницу для проверки файла и папки")
                    if payload.get("comment_key") != key:
                        raise FileCommentConflict("Комментарий относится к другому файлу или папке. Ваш текст остался в поле; откройте нужный файл заново")
                    record = metadata_store().save_comment(target,payload.get("comment"),payload.get("revision")) if DATABASE_ONLY else file_comments.save(target, payload.get("comment"), payload.get("revision"))
                self.send_json({"path": relative, "comment_key": key, **record})
                return
            elif route == "/api/document-relevance":
                self.send_json(document_relevance(payload.get("path", ""), payload))
                return
            elif route == "/api/image-report":
                with order_folders.LOCK:
                    guard_database(order_store().database, payload.get("path", ""), include_children=True)
                    report = create_image_report(payload.get("path", ""), payload.get("files"))
                self.send_json(report, 201)
                return
            elif route == "/api/files-trash-preview":
                self.send_json(file_trash.preview(DATA_ROOT, payload.get("path", ""), payload.get("files")))
                return
            elif route == "/api/event-trash-preview":
                self.send_json(event_trash.preview(order_store(), payload.get('path')))
                return
            elif route == "/api/event-trash":
                with RUN_LOCK, file_comments.LOCK, PRINT_LOCK, STATUS_LOCK:
                    result = event_trash.remove(order_store(), payload)
                self.send_json(result)
                schedule_todo_refresh()
                return
            elif route == "/api/event-trash-restore":
                with RUN_LOCK, file_comments.LOCK, PRINT_LOCK, STATUS_LOCK:
                    result = event_trash.restore(order_store(), payload.get('session'))
                self.send_json(result)
                schedule_order_sync()
                schedule_todo_refresh()
                return
            elif route == "/api/files-trash":
                with file_comments.LOCK:
                    guard_database(order_store().database, payload.get("path", ""), include_children=True)
                    result = file_trash.remove(DATA_ROOT, payload.get("path", ""), payload.get("files"), payload.get("confirmed"),database=order_store().database if DATABASE_ONLY else None)
                self.send_json(result)
                return
            elif route in {"/api/files-trash-list", "/api/event-trash-list"}:
                events = event_trash.list_sessions(order_store())
                sessions, errors = [], []
                if route == "/api/files-trash-list":
                    try:
                        sessions = file_trash.list_sessions(DATA_ROOT, errors=errors,
                                                           database=order_store().database if DATABASE_ONLY else None,
                            reader=lambda path: icloud_access.read_bytes(path, max_bytes=20 * 1024 * 1024))
                    except (OSError, ValueError, sqlite3.Error):
                        errors.append({"session": None})
                warning = "Часть корзины файлов сейчас недоступна. Список файлов может быть неполным; закрой и открой корзину ещё раз. События показаны из базы." if errors else ""
                self.send_json({"sessions": sessions, "events": events, "warning": warning})
                return
            elif route == "/api/files-trash-restore":
                with file_comments.LOCK:
                    guard_database(order_store().database, "", include_children=True)
                    result = file_trash.restore(DATA_ROOT, payload.get("session"),
                                                database=order_store().database if DATABASE_ONLY else None)
                self.send_json(result)
                return
            elif route == "/api/status":
                if DATABASE_ONLY:
                    raise ValueError("Сохрани карточку через редактор базы с проверкой версии")
                save_status(payload.get("path", ""), payload.get("status"), payload.get("note", ""), payload.get("financial_status"),
                            payload.get("todo_items", order_document.UNSET_TODOS), payload.get("purchase_items", order_document.UNSET_TODOS))
            elif route == "/api/note":
                if DATABASE_ONLY:
                    raise ValueError("Сохрани заметку через редактор базы с проверкой версии")
                save_note(payload.get("path", ""), payload.get("note", ""))
            elif route == "/api/open":
                target = safe_path(payload.get("path", ""))
                if not target.exists():
                    raise FileNotFoundError("Папка или файл не найдены")
                subprocess.Popen(["open", "-R", str(target)] if payload.get("reveal") else ["open", str(target)])
            else:
                self.send_json({"error": "Неизвестный запрос"}, 404)
                return
            self.send_json({"ok": True})
        except FileNotFoundError as error:
            self.send_json({"error": str(error)}, 404)
        except invoice_buyer_lookup.BuyerLookupError as error:
            self.send_json({"error": str(error)}, error.status)
        except (order_deadlines.WeekHighlightConflict, file_uploads.UploadConflict) as error:
            self.send_json({"error": str(error)}, 409)
        except file_uploads.UploadBusy as error:
            self.send_json({"error": str(error)}, 429)
        except (reconciliations.ReconciliationConflict, invoices.InvoiceConflict, PrintConflict, OrderConflict, work_orders.SupplierFavoriteConflict, ClientActivityConflict, client_colors.ClientColorConflict, FileCommentConflict, file_trash.TrashConflict, order_folders.OrderFolderConflict, object_years.YearGroupConflict, folder_rename.FolderRenameConflict, FolderNoteConflict, event_folders.EventFolderConflict, EventRenamePending) as error:
            self.send_json({"error": str(error)}, 409)
        except (ValueError, UnicodeDecodeError) as error:
            self.send_json({"error": str(error)}, 400)
        except OSError as error:
            self.send_json({"error": f"Не удалось выполнить действие: {error}"}, 500)
        except sqlite3.Error:
            self.send_json({'error': 'Локальная база временно недоступна'}, 503)


# Разбирает параметры запуска и выполняет основной сценарий программы.
# Координирует фоновые потоки через локальные события или блокировки.
def serve():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else SERVER_PORT
    if DATABASE_ONLY:
        with metadata_store().connect():
            pass
        metadata_store().backup("before-migration")
        metadata_store().backup("before-supplier-palette-v2")
    discarded = order_store().discard_service_orders() if not DATABASE_ONLY else 0
    if discarded:
        print(f"Тестовые регистрации служебных папок убраны: {discarded}", flush=True)
    migration = migrate_statuses() if not DATABASE_ONLY else None
    if migration:
        print(f"Статусы перенесены в папки: {migration['migrated']}. Архив: {migration['archive']}", flush=True)
        if migration["unresolved"]:
            print("Папки не сопоставлены; записи сохранены в архиве: " + ", ".join(migration["unresolved"]), flush=True)
    server = ThreadingHTTPServer((SERVER_HOST, port), ManagerHandler)
    server.daemon_threads = False
    remote_server = None
    try:
        remote_server = remote_access.start(ManagerHandler, CONFIG_FILE, caldav_orders=caldav_orders)
        if remote_server:
            server.password_gate = remote_server.password_gate
    except (OSError, ValueError, configparser.Error):
        # The separate listener fails closed; the existing LAN address stays up.
        print('Внешний вход не запущен: проверь настройки remote_access', flush=True)
    thumbnail_stop = threading.Event()
    thumbnail_worker = threading.Thread(target=thumbnail_cache.supervise,
                                        args=(DATA_ROOT, DATA_DIR, thumbnail_stop), daemon=True)
    inbox_stop = threading.Event()
    inbox_worker = threading.Thread(target=telegram_inbox.worker,
                                    args=(order_store(), DATA_DIR, inbox_stop, send_calendar_command), daemon=False)
    # Останавливает приём запросов и позволяет начатым обработчикам завершиться.
    # Срабатывает в основном потоке, а shutdown выполняет отдельный поток.
    def shutdown(signum, frame):
        if not HANDOFF_STOP.is_set():
            HANDOFF_STOP.set()
            inbox_stop.set()
            thumbnail_stop.set()
            threading.Thread(target=server.shutdown, daemon=True).start()

    signal.signal(signal.SIGTERM, shutdown)
    threading.Thread(target=order_sync_worker, daemon=False).start()
    threading.Thread(target=mobile_sync_worker, daemon=True).start()
    threading.Thread(target=order_todo_worker, daemon=True).start()
    threading.Thread(target=client_activity_worker, daemon=True).start()
    threading.Thread(target=metadata_worker, daemon=True).start()
    if DATABASE_ONLY:
        threading.Thread(target=recovery_backup.worker,
                         args=(order_store().database, DATA_ROOT, APP_DIR), daemon=True).start()
    thumbnail_worker.start()
    inbox_worker.start()
    print(f"Менеджер заказов: http://127.0.0.1:{port}", flush=True)
    print(f"Адрес сервера: {SERVER_HOST}:{port}", flush=True)
    print(f"Папка данных: {DATA_ROOT}", flush=True)
    print(f"Настройки: {CONFIG_FILE}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        HANDOFF_STOP.set()
    finally:
        if remote_server is not None:
            remote_server.shutdown()
            remote_server.server_close()
        inbox_stop.set()
        inbox_worker.join()
        thumbnail_stop.set()
        thumbnail_worker.join(timeout=7)
        server.server_close()
        object_move.wait_for_jobs()
        order_nas_archive.wait_for_jobs()


# Удерживает блокировку рабочей установки на весь срок жизни сервера.
# Пока база передана другой машине, запуск останавливается до открытия SQLite.
def main():
    data = DATA_DIR.resolve()
    data.mkdir(parents=True, exist_ok=True)
    with (data / ".handoff-run.lock").open("a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise SystemExit("Эта установка менеджера уже запущена") from None
        if (data.parent / ".handoff-parked.json").exists():
            raise SystemExit("Менеджер остановлен для передачи рабочей базы между компьютерами")
        serve()


if __name__ == "__main__":
    main()
