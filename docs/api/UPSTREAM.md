Vendored REST contract baseline: https://github.com/jo-inc/camofox-browser/blob/v1.18.1/openapi.json
Commit: 39c82094013480b373df6600d44c7f036f58356e
The managed runtime is pinned to [Camofox 1.19.0](https://github.com/jo-inc/camofox-browser/releases/tag/v1.19.0). The vendor baseline keeps the existing MCP tool contract.

MIT licensed; see vendor/CAMOFOX-LICENSE. Preserve REST semantics; annotate runtime routes missing from OpenAPI in supplemental.json and test them against the pinned source.
