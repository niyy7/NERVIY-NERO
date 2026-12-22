# Rustudio Android integration

Status: initial Android handoff is implemented in the NERVIY branch. This is not a live MCP connection to the Rustudio editor.

## Verified Rustudio Android contract

The official Rustudio Android manifest currently declares:
- Package: `io.github.rippelz.rustudio`
- Android activity: `io.github.rippelz.rustudio.RustudioActivity`
- File open action: `android.intent.action.VIEW`
- Supported place/model suffixes: `.rbxl`, `.rbxlx`, `.rbxm`, `.rbxmx`
- The intent filter accepts `content:` / `file:` URIs with a wildcard MIME type.

Official sources:
- https://github.com/rustudio-org/rustudio
- https://github.com/rustudio-org/rustudio/blob/main/tools/android/AndroidManifest.xml
- https://web.rustudio.org/mobile

## What NERVIY implements

1. Android package visibility for the official package.
2. Native detection through PackageManager and an explicit `isRustudioInstalled()` check.
3. Native app launch using the package's launcher intent.
4. Project import through a temporary NERVIY `content://` URI granted read access to Rustudio. No project bytes are sent to a remote server.
5. UI file validation for `.rbxl`, `.rbxlx`, `.rbxm`, and `.rbxmx`; direct import is capped at 24 MiB to keep the phone's memory use bounded.
6. A dedicated Rustudio tab in the Android App Hub, with installation state, open, recheck and project import actions.
7. The UI reports real installed/launch/chooser state; it does not show a fabricated CONNECTED badge.

## What is not claimed

The public README documents an MCP server exposed through the `rustudio mcp` command. The Android manifest inspected for this integration does not document an Android MCP endpoint/service. Therefore NERVIY currently supports launching Rustudio and handing off supported project files; it does not claim to attach to a live Rustudio MCP server on the phone.

A future live-edit integration needs a supported local MCP endpoint exposed by the Rustudio Android app, documented transport, authentication, and explicit user permission. Desktop MCP configuration must not be copied into an Android-only flow without that endpoint.

## User flow on Android

1. Install Rustudio from its official Android page.
2. Open NERVIY > Central do Aplicativo > Rustudio.
3. Tap **Reverificar**. The status should change to **Instalado** when Android can resolve the official app package.
4. Tap **Abrir Rustudio**, or choose **Importar projeto Roblox** and select one of the supported formats.
5. Android opens the selected project in Rustudio. If Android shows a chooser, select Rustudio manually.

Files above 24 MiB should be opened from Rustudio's own file picker. This is an intentional memory-safety limit in the direct handoff.
