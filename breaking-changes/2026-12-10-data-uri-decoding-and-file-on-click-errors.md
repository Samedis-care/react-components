# Data URIs are decoded as RFC 2397 defines them, and a file entry reports a rejected onClick

- **Date:** 2026-12-10
- **Kind:** behavior
- **Scope:** `utils` (`dataToFile`, `getDataUriMime`); `standalone/FileUpload/Generic/File`
  (the file entry of `FileUploadGeneric`, props `downloadLink` and `onClick`); the
  multipart requests of `RailsApiClient` (form values that are data URIs)

## What changed

`dataToFile` reads a data URI as RFC 2397 defines it:

- Data whose header does not end in `;base64` is percent-encoded
  (`data:text/plain,hello%20world`) and is decoded into its bytes. It used to be decoded as
  base64: `dataToFile` threw, or returned garbage.
- A data URI that names no mime type (`data:,…`, `data:;base64,…`) gives a `text/plain`
  Blob. It used to throw.
- The data runs to the end of the URI, so a comma in it (`data:text/plain,a,b`) is kept. It
  used to end the data.
- The Blob's (or File's) type keeps the URI's `charset` parameter
  (`text/plain;charset=utf-8`). Other parameters, such as `name`, are still left out. It
  used to be the mime type alone.
- It still throws for a URI without a comma and for base64 data that is not base64.

`getDataUriMime` returns the mime type also for a URI without parameters (`text/plain`
for `data:text/plain,…`), where it returned null. For `data:;base64,…` it returns null
instead of `""`.

A file entry whose `downloadLink` is a data URI:

- opens every data URI that `dataToFile` reads through an object URL of its data, as
  before for base64 ones;
- opens one that `dataToFile` cannot read as it is (`onClick` gets the URI itself), and
  reports the error through `captureError` with the source `File.downloadLink`. It used to
  open nothing and leave an unhandled rejection;
- revokes its object URL also when `onClick` rejects. The URL used to stay alive.

A rejected (or throwing) `onClick` of a file entry, for any link, is reported through
`captureError` with the source `File.onClick`, instead of being left unhandled.

`RailsApiClient` sends a form value that is a percent-encoded data URI as a file part of
its data, where building the request threw or the part held the wrong bytes. A file part
made from a data URI with a `charset` parameter has it in its type.

## Why

A data link that was not base64 opened nothing and left an unhandled rejection behind, or
opened garbage. A text whose charset was dropped opened garbled: a browser reads a
`text/plain` Blob without a charset as windows-1252. A rejected `onClick` left the object
URL of a data link alive.

## Migration

Nothing to do.

Required for any app that handled the rejection of a file entry's `onClick` through a
global `unhandledrejection` handler: the rejection now reaches `configureErrorReporting`'s
`report` instead.
