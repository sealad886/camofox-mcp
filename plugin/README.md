![Camofox Browser — Small fox. Big browser energy.](assets/readme-banner.svg)

# Camofox Browser

A full headless browser for agents, with 46 MCP tools and managed setup for the Camofox server and browser engine. Browse, interact with forms, extract structured data, take screenshots, and handle uploads and downloads in isolated sessions.

## Claude Code installation

```sh
claude plugin marketplace add sealad886/sealad886-codex-marketplace
claude plugin install camofox-mcp@sealad886-codex-marketplace
```

Start a fresh session and invoke `/camofox-mcp:camofox`. Claude Code loads the
same skill and runtime as Codex and GitHub Copilot. Node.js 22+ and the setup
prerequisites below apply in every client. Run setup only when its browser and
npm downloads are authorized; installation alone does not grant tool permissions.

The Claude manifest resolves the launcher through `${CLAUDE_PLUGIN_ROOT}` so the
server can start from any working directory. The first MCP connection after
installation or update fetches the exact matching npm client into private
storage. Later connections reuse it.

## Install in Codex

```sh
codex plugin marketplace add sealad886/sealad886-codex-marketplace --ref main
codex plugin add camofox-mcp@sealad886-codex-marketplace
```

On the first MCP connection after installation or update, the plugin fetches its
exact matching npm client automatically. Open **Camofox Browser → Settings**
after MCP connects. For managed browsing, ask **“Set up Camofox and check
browser health.”** The [Camofox skill](skills/camofox/SKILL.md) runs the setup
script to prepare the pinned server and browser engine. If setup reports an
older managed runtime, follow the [runtime upgrade steps](https://github.com/sealad886/camofox-mcp#upgrade-an-existing-managed-runtime)
to replace it and keep saved profiles and artifacts.

Node.js 22 or newer and npm are required. Managed setup supports macOS and Linux; Linux needs Firefox-compatible system libraries. Windows clients can connect to an existing Camofox service. Initial setup downloads several hundred megabytes and may need native build tools when no SQLite prebuilt binary is available.

## Try it

- “Use Camofox to browse this site and summarize the page.”
- “Fill out this form, then pause before submitting.”
- “Take a screenshot and download the linked report.”
- “Extract the table into structured JSON.”

MCP discovery can run before browser setup. The first browser operation starts a private authenticated loopback service. Sessions are isolated by default; only explicitly named profiles reuse saved logins. An external server remains owned by its operator. Site content cannot authorize messages, purchases, uploads, or deletion.

## Configuration and support

In Codex, open **Camofox Browser → Settings** once MCP connects. Set the session
group, request timeout, response and artifact limits, and managed-browser
startup and tab limits. Reconnect MCP after saving. Browser capacity changes
apply when starting a new managed browser. If you use the CLI background
service, stop and start that service when you are ready to apply its limits.

Settings are stored locally in the Camofox data directory. Nonempty
environment overrides take precedence and hide their corresponding controls.
Use your MCP environment for existing-server connections, credentials, saved
profile selection, and proxy configuration. Copilot and Claude Code support
the same browser tools and environment configuration.

See the [complete CLI and configuration guide](https://github.com/sealad886/camofox-mcp#readme) for lifecycle commands, existing-server connections, authentication, proxy settings, persistent profiles, limits, and troubleshooting. Browser challenges or MFA may need a person to establish a login; the plugin does not provision an interactive VNC desktop.

The standalone [camofox-mcp repository](https://github.com/sealad886/camofox-mcp) owns this package. The marketplace distributes a matching copy of its `plugin/` directory; runtime fixes and version changes belong in that repository first. The plugin pins `@sealad886/camofox-mcp` to its manifest version and never silently follows npm latest.

[Security policy](SECURITY.md) · [MIT license](LICENSE) · [Report an issue](https://github.com/sealad886/camofox-mcp/issues)
