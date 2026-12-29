# @specitect/icons-aws

AWS Architecture Icons for [Specitect](https://github.com/ppeeou/specitect#readme). Use them as `aws:<name>`, for example `aws:lambda`.

This is an unofficial package. It is not affiliated with or endorsed by Amazon Web Services.
AWS and the service names are trademarks of Amazon.com, Inc. or its affiliates.

## License

The icons are licensed under **CC-BY-ND 2.0** (see [LICENSE](LICENSE)), not MIT.
You may redistribute them with attribution. You may not modify them.

- Source: https://github.com/awslabs/aws-icons-for-plantuml, tag `v23.1`, file `dist/aws-icons-mermaid.json`
- SHA-256: `36bff63d2b9f5f94021543a0f0e3b2ed845062a1953eb9038dbf23651fd47111`
- The file in `vendor/` is byte-for-byte the upstream file.

`index.js` and `aliases.json` are MIT, like the rest of Specitect.

## Rules for maintainers

- Do not edit, optimize, recolor or crop anything in `vendor/`.
- To update, replace the file with a newer upstream release and update the tag and hash above.
- Short names (`aws:ecs`) belong in `aliases.json`. `node --test` checks that each one points to a real icon.
