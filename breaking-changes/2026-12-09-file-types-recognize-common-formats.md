# getFileType recognizes AAC and more common formats

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `standalone/FileUpload` (`getFileType`, `getFileIcon`, `getFileIconOrDefault`
  and the extension and MIME tables in `Generic/File`)

## What changed

- `.aac` files are audio. The audio table listed `acc` instead, so `.aac` files were
  unknown and `.acc` files were audio; a `.acc` file is now unknown (generic file icon).
- These extensions and MIME types are classified:
  - archive: `gz`, `tgz`, `bz2`, `xz`; `application/gzip`, `application/x-gzip`,
    `application/x-bzip2`, `application/x-xz`
  - audio: `m4a`, `flac`, `aif`, `aiff`, `wma`
  - image: `avif`, `tif`, `tiff`, `heic`, `heif`, `ico`, `jfif`
  - video: `m4v`, `wmv`, `mpg`
  - code: `htm`, `scss`, `java`, `sh`, `sql`, `json`, `yaml`, `yml`, `mjs`, `cjs`;
    `application/javascript`, `text/xml`, `application/json`
  - text: `md`, `log`; `text/markdown`
  - excel: `xlsb`, `xlam`; power-point: `ppam`

  File lists show these files with the icon of their type instead of the generic file
  icon.

## Why

These are common formats: phone photos and recordings, scans, compressed backups, data
and configuration files, and Office formats whose MIME types were already listed. Unless
they came with a MIME type the tables knew, they got the generic file icon, and a caller
that chooses by the type, for example whether to preview a file, treated them as unknown.

## Migration

- Nothing to do for the icons.
- Required for any app that decides by `getFileType`'s result whether it can preview a
  file, for example by showing every `"image"` in an `<img>` and every `"audio"` in an
  `<audio>`: these files now get a type, so the preview is offered for them too. The type
  says what a file is, not whether the browser can show it: Chrome, Edge and Firefox show
  no HEIC or TIFF image and play no AIFF or WMA file, as was already the case for files
  whose MIME type is `image/heic`, `image/tiff`, `audio/aiff` or `audio/x-ms-wma`. If the
  app should not offer such a preview, check the extension or MIME type before offering
  it:

  ```ts
  const NOT_SHOWN = ["heic", "heif", "tif", "tiff", "aif", "aiff", "wma"];
  const canPreview = (name: string, mimeType: string) =>
    ["image", "audio", "video", "pdf"].includes(getFileType(name, mimeType) ?? "") &&
    !NOT_SHOWN.includes(getFileExt(name).toLowerCase());
  ```

- Code that reads the exported tables (`AudioFileExtensions`, `ArchiveMimeType`, …) sees
  the new entries, and no `acc`.
