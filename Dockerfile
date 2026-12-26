FROM docker.io/library/ubuntu:26.04@sha256:a8417def3fc37c2d8cf513fe69ef871d415a45a27847779fae461c5047710edd AS node
SHELL ["/bin/bash", "-o", "pipefail", "-c"]
ARG NODE_VERSION=24.24.0
ARG NODE_SHA256=e18f625c59096773a08eabc889e41a9b44a265478ca3ad36441b66f8216dde17
# hadolint ignore=DL3008
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl xz-utils \
 && rm -rf /var/lib/apt/lists/*
RUN curl -fsSLo /tmp/node.tar.xz "https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-linux-x64.tar.xz" \
 && echo "${NODE_SHA256}  /tmp/node.tar.xz" | sha256sum -c - \
 && mkdir -p /opt/node \
 && tar -xJf /tmp/node.tar.xz -C /opt/node --strip-components=1 --no-same-owner \
 && rm /tmp/node.tar.xz
ENV PATH=/opt/node/bin:${PATH}

FROM node AS deps
SHELL ["/bin/bash", "-o", "pipefail", "-c"]
ARG PNPM_VERSION=12.29.0
ARG PNPM_SHA512=983aee2829ac194aa37dd3e7f14b84f1ffc0cb33a73388ce39c57e6e23255304d9d899e6649db3d099f46acccdc5a322051ee7a7ca8abd4abe869fb31d86d341
RUN curl -fsSLo /tmp/pnpm.tgz "https://registry.npmjs.org/@pnpm/exe.linux-x64/-/exe.linux-x64-${PNPM_VERSION}.tgz" \
 && echo "${PNPM_SHA512}  /tmp/pnpm.tgz" | sha512sum -c - \
 && tar -xzf /tmp/pnpm.tgz -C /usr/local/bin --strip-components=1 --no-same-owner package/pnpm \
 && rm /tmp/pnpm.tgz
WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY vendor/ ./vendor/

RUN pnpm install --frozen-lockfile --ignore-scripts

FROM node AS builder
WORKDIR /app

ENV NEXT_TELEMETRY_DISABLED=1

COPY --from=deps /app/node_modules ./node_modules
COPY . .

RUN node_modules/.bin/next build \
 && node scripts/copy-next-static.js \
 && node_modules/.bin/tsc -p tsconfig.prober.json

RUN rm -rf .next/standalone/node_modules/typescript \
      .next/standalone/node_modules/.pnpm/node_modules/typescript \
      .next/standalone/node_modules/.pnpm/typescript@* \
 && chown -R 1001:1001 .next/standalone

FROM docker.io/library/ubuntu:26.04@sha256:a8417def3fc37c2d8cf513fe69ef871d415a45a27847779fae461c5047710edd AS rootfs
SHELL ["/bin/bash", "-o", "pipefail", "-c"]
ARG CHISEL_VERSION=v1.5.1
ARG CHISEL_SHA384=89612f46de83e850aae11fca26a32a22cc2964891f2cc538211b906787d2b83e4496fa203a5074e06a9932f1fbe84a73
ARG CHISEL_RELEASES_COMMIT=2946deb112bf896ed35d42ac4f63a50c39c8aa96
# hadolint ignore=DL3008
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl jq zstd
RUN curl -fsSLo /tmp/chisel.tar.gz "https://github.com/canonical/chisel/releases/download/${CHISEL_VERSION}/chisel_${CHISEL_VERSION}_linux_amd64.tar.gz" \
 && echo "${CHISEL_SHA384}  /tmp/chisel.tar.gz" | sha384sum -c - \
 && tar -xzf /tmp/chisel.tar.gz -C /usr/local/bin chisel \
 && mkdir -p /tmp/chisel-releases \
 && curl -fsSL "https://github.com/canonical/chisel-releases/archive/${CHISEL_RELEASES_COMMIT}.tar.gz" \
    | tar -xz -C /tmp/chisel-releases --strip-components=1 \
 && mkdir -p /rootfs \
 && chisel cut --release /tmp/chisel-releases --root /rootfs \
      base-files_base base-files_release-info base-files_tmp base-files_chisel \
      libc6_libs libgcc-s1_libs libstdc++6_libs
WORKDIR /tmp/debs
RUN mkdir -p /rootfs/var/lib/dpkg/status.d \
 && zstd -dc /rootfs/var/lib/chisel/manifest.wall \
    | jq -r 'select(.kind == "package") | "\(.name) \(.version) \(.sha256)"' \
    | while read -r name version sha; do \
        apt-get download -q "${name}=${version}" || exit 1; \
        deb=$(ls "${name}"_*.deb) || exit 1; \
        echo "${sha}  ${deb}" | sha256sum -c - >/dev/null || exit 1; \
        { dpkg-deb -f "${deb}" && echo "Status: install ok installed"; } \
          > "/rootfs/var/lib/dpkg/status.d/${name}" || exit 1; \
      done \
 && ls /rootfs/var/lib/dpkg/status.d

FROM scratch AS runner
COPY --from=rootfs /rootfs/ /
COPY --from=node /opt/node/bin/node /usr/local/bin/node
WORKDIR /app

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3001 \
    HOSTNAME=0.0.0.0

COPY --from=builder /app/.next/standalone ./

USER 1001:1001

EXPOSE 3001

ENTRYPOINT ["/usr/local/bin/node"]
CMD ["server.js"]
