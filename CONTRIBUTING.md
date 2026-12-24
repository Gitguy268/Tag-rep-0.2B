# Contributing

Thanks for helping with Tag-rep-0.2B.

By taking part you agree to the [Code of Conduct](CODE_OF_CONDUCT.md). Report security problems privately: see [SECURITY.md](SECURITY.md).

## Check your change

```sh
node test.cjs
```

This needs the built weights. The README explains how to make them.

## Good to know

- Do not commit model weights, datasets, caches or `.env` files. The weights live on Hugging Face.
- Keep the runtime free of network calls and outside packages.
- Keep a pull request to one change and say why you made it.
