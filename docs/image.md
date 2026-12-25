# Refreshing the pins

Every build input is pinned to content. `src/repository.test.ts` checks the
parts that must agree.

| Pin           | Where the new value comes from                                                                                                                                   |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ubuntu digest | `docker pull ubuntu:26.04 && docker inspect --format '{{index .RepoDigests 0}}' ubuntu:26.04`, in both `FROM` lines                                              |
| Node          | `https://nodejs.org/dist/vX.Y.Z/SHASUMS256.txt`, after `gpgv --keyring ./pubring.kbx SHASUMS256.txt.sig SHASUMS256.txt` with the keys from `nodejs/release-keys` |
| pnpm          | `pnpm view @pnpm/exe.linux-x64@X.Y.Z dist.integrity`, base64 to hex with `base64 -d \| xxd -p -c 200`; bump `packageManager` with it                             |
| chisel        | The sha384 its GitHub release publishes, and a commit of `canonical/chisel-releases`                                                                             |
| Trivy action  | `gh api repos/aquasecurity/trivy-action/git/ref/tags/vX.Y.Z`; pinned by commit because upstream has moved its tags                                               |

The runtime root is cut from Ubuntu packages by chisel, whose manifest scanners
do not read. The `rootfs` stage therefore writes a dpkg `status.d` entry for each
package, checked against the manifest's sha256. Without it a clean scan means
nothing.

Prefer a fixed dependency or base image to an entry in `.trivyignore.yaml`.

## The vendored `@carneirofc/ui`

It is a tarball in `vendor/`, so installs need no registry token. To update it,
pack a release tag of `deedlit.dev.ui` and swap the file:

```bash
pnpm --filter @carneirofc/ui build
pnpm --filter @carneirofc/ui pack --pack-destination <portal>/vendor
```

Then point `package.json` at the new file, delete the old one and run
`pnpm install` to refresh the integrity hash.
