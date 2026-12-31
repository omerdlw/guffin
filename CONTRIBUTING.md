# Contributing

Found a bug, or missing something? [Open an issue](https://github.com/omerdlw/guffin/issues) first, so we can agree on what should happen before you write code.

## Run it

The [README](README.md#installation) covers setup.

## Check it

```bash
npm run verify
```

This checks the changelog, format, types, lint, styles and icons, runs the tests and builds both sides. CI also runs `npm run test:db`, which needs Docker.

## Release

Every update is one commit and takes the next patch number: `1.0.1`, `1.0.2`, `1.0.3`.

1. Set the version with `npm version patch --no-git-tag-version`.
2. Add a section headed with the version and the date, such as `## 1.0.1 - 2 January 2027`, to the top of [CHANGELOG.md](CHANGELOG.md), in words for those who use the project.
3. Run `npm run verify`, commit and push to `main`.
4. Wait for CI. If it fails, correct the same commit and push it again under the same version.
5. When CI is green, tag the commit: `git tag v1.0.1 && git push origin v1.0.1`.

The tag runs the checks again, then makes a GitHub release from the section of the changelog. A version that has been published is never changed; a mistake in it takes the next number.
