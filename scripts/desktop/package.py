"""Build the Windows x64 trial from a clean public build. Never include local state."""
from pathlib import Path
from hashlib import sha256
from zipfile import ZipFile, ZIP_DEFLATED
import json
import sys

root = Path(__file__).resolve().parents[2]
node, notice, destination = map(Path, sys.argv[1:])
digest = "48d1892809ac34d21aed7b21b3fbf6d6a4273b34a6637215e02f2d8fcefcb38e"
if sha256(node.read_bytes()).hexdigest() != digest:
    raise ValueError("Expected the official Node 24.24.0 win-x64/node.exe")
if "project_id" in json.loads((root / ".openai/hosting.json").read_text("utf8")):
    raise ValueError("Use a public source checkout without a Site identifier")
for required in ["dist/server/index.js", "dist/client/favicon.svg", "drizzle/0029_trip_locations.sql"]:
    if not (root / required).is_file():
        raise ValueError("Build first: " + required)

lock = json.loads((root / "package-lock.json").read_text("utf8"))["packages"]
seen = set()


def package(folder):
    if folder in seen:
        return
    seen.add(folder)
    meta = lock[folder.as_posix()]
    if json.loads((root / folder / "package.json").read_text("utf8"))["version"] != meta["version"]:
        raise ValueError("Run npm ci first")
    for file in (root / folder).rglob("*"):
        if "node_modules" not in file.relative_to(root / folder).parts:
            add(file)
    for group in ["dependencies", "optionalDependencies"]:
        for name in meta.get(group, {}):
            for parent in (folder, *folder.parents):
                child = parent / "node_modules" / name
                if (root / child / "package.json").is_file():
                    package(child)
                    break
            else:
                if group == "dependencies":
                    raise ValueError(name)


def add(file):
    rel = file.relative_to(root)
    if file.is_symlink() or ".vite" in rel.parts or file.suffix == ".map":
        return
    if not file.is_file():
        return
    if file.name.startswith(".env") or file.suffix in {".sqlite", ".db", ".pem", ".key"}:
        raise ValueError(rel)
    archive.write(file, "app/" + rel.as_posix())


with ZipFile(destination, "x", ZIP_DEFLATED, compresslevel=4) as archive:
    archive.write(node, "app/node.exe")
    archive.write(notice, "app/NODE-LICENSE.txt")
    for script, flag in [("Start", ""), ("Backup", "--backup"), ("Restore", "--restore")]:
        command = '@echo off\r\nchcp 65001 >nul\r\ncd /d "%~dp0app" || exit /b 1\r\n'
        command += '".\\node.exe" scripts\\desktop\\local.mjs ' + flag + '\r\n'
        command += 'set "result=%errorlevel%"\r\n'
        command += ('pause\r\n' if flag else 'if not "%result%"=="0" pause\r\n')
        archive.writestr(script + ".cmd", command + 'exit /b %result%\r\n')
    for name in ["LICENSE", "NOTICE", "THIRD_PARTY_NOTICES.txt", "scripts/desktop/local.mjs",
                 "scripts/desktop/welcome.html"]:
        add(root / name)
    archive.write(root / "docs/start.md", "Readme.txt")
    for guide in ("trade-workflow.md", "field-kit.md"):
        archive.write(root / "docs" / guide, guide)
    for file in (root / "drizzle").glob("*.sql"):
        add(file)
    for folder in ["dist/client", "dist/server"]:
        for file in (root / folder).rglob("*"):
            add(file)
    package(Path("node_modules/miniflare"))
print(destination.name, destination.stat().st_size, len(seen), "runtime packages")
