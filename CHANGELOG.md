# Changelog

## [0.1.7](https://github.com/sealad886/camofox-mcp/compare/v0.1.6...v0.1.7) (2026-12-14)


### Bug Fixes

* **plugin:** install Camofox runtimes directly from npm ([02bbdd3](https://github.com/sealad886/camofox-mcp/commit/02bbdd3878312021c2f01bcc80dc061800efa939))

The marketplace launcher installs the npm client and its dependencies from the
public npm registry. The first managed browser operation installs the pinned
AskJo runtime and fetches missing engine assets from the upstream release.

## [0.1.6](https://github.com/sealad886/camofox-mcp/compare/v0.1.5...v0.1.6) (2026-12-14)


### Bug Fixes

* **runtime:** pin Camofox browser 1.19.0 ([2da6f06](https://github.com/sealad886/camofox-mcp/commit/2da6f0671925e38843d45016f8a5325dec396085))

Existing managed installs can replace the older runtime using the [upgrade
steps](README.md#upgrade-an-existing-managed-runtime), which preserve profiles,
settings, and artifacts.

## [0.1.5](https://github.com/sealad886/camofox-mcp/compare/v0.1.4...v0.1.5) (2026-12-14)


### Features

* **plugin:** provision the matching npm client on first launch ([f0d0639](https://github.com/sealad886/camofox-mcp/commit/f0d0639d3dbea2bbe6cab625230c979a8d1fcf9b))

## [0.1.4](https://github.com/sealad886/camofox-mcp/compare/v0.1.3...v0.1.4) (2026-12-14)


### Features

* **settings:** configure Camofox from plugin settings ([abeda48](https://github.com/sealad886/camofox-mcp/commit/abeda48c1624d41718e703ce92d9cc4604ee78b4))

## [0.1.3](https://github.com/sealad886/camofox-mcp/compare/v0.1.2...v0.1.3) (2026-12-05)


### Bug Fixes

* **license:** correct copyright holder name ([686b5a2](https://github.com/sealad886/camofox-mcp/commit/686b5a29e40133812dd79481cd65607484678e2a))
* **license:** correct copyright holder name ([#12](https://github.com/sealad886/camofox-mcp/issues/12)) ([b3c0167](https://github.com/sealad886/camofox-mcp/commit/b3c016725b61dc25151794c440221bc46b000fcc))
* **release:** handle npm processing and PR finalization ([#9](https://github.com/sealad886/camofox-mcp/issues/9)) ([26968cb](https://github.com/sealad886/camofox-mcp/commit/26968cb4bc86cfb727a73876aab9e8491ada4a46))
* **release:** recover npm visibility and PR finalization ([26968cb](https://github.com/sealad886/camofox-mcp/commit/26968cb4bc86cfb727a73876aab9e8491ada4a46))
* **release:** recover npm visibility and PR finalization ([2aedc39](https://github.com/sealad886/camofox-mcp/commit/2aedc39fe97753fda67cc40797e183eabacb0b55))

## [0.1.2](https://github.com/sealad886/camofox-mcp/compare/v0.1.1...v0.1.2) (2026-11-11)


### Bug Fixes

* **deps:** refresh patched body-parser resolution ([afb2652](https://github.com/sealad886/camofox-mcp/commit/afb26527513cfa72b629a5da68887f6bc937e7ac))
* **packaging:** use the shared plugin marketplace only ([610066b](https://github.com/sealad886/camofox-mcp/commit/610066b101e2179b77250ea63f91c2aeef91b729))
* **packaging:** use the shared plugin marketplace only ([bee9083](https://github.com/sealad886/camofox-mcp/commit/bee90834ccd0c8ebe556d560efd3a58696ced020))
* **plugin:** add Claude Code marketplace compatibility ([dc5df52](https://github.com/sealad886/camofox-mcp/commit/dc5df52b970fe0623d18d9e896cdaee5cb86d9ef))
* **plugin:** add Claude Code marketplace compatibility ([5fd981e](https://github.com/sealad886/camofox-mcp/commit/5fd981e9ffdd39754821f20e1d5baa12b2654a52))
* **plugin:** add Claude Code marketplace compatibility ([#6](https://github.com/sealad886/camofox-mcp/issues/6)) ([dc5df52](https://github.com/sealad886/camofox-mcp/commit/dc5df52b970fe0623d18d9e896cdaee5cb86d9ef))
* **plugin:** preserve marketplace README branding ([2bb56b0](https://github.com/sealad886/camofox-mcp/commit/2bb56b05ed8b7c5e22e9b2e4a58e48a9526841ee))

## [0.1.1](https://github.com/sealad886/camofox-mcp/compare/v0.1.0...v0.1.1) (2026-10-21)


### Features

* add complete Camofox MCP plugin and managed runtime ([1c7556a](https://github.com/sealad886/camofox-mcp/commit/1c7556af645d58c948be82a9d589390aa0cf7256))


### Bug Fixes

* **docs:** finish Camofox onboarding and plugin package ([c10add6](https://github.com/sealad886/camofox-mcp/commit/c10add613f56b0d35da41072ceaab51fd8552b82))
* **docs:** finish Camofox onboarding and plugin package ([422c704](https://github.com/sealad886/camofox-mcp/commit/422c704422ca9bb77285af15ff9a13a4cf7a1663))
