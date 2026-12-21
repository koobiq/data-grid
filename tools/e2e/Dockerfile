ARG PLAYWRIGHT_VERSION

FROM mcr.microsoft.com/playwright:v${PLAYWRIGHT_VERSION}-noble

WORKDIR /app

# Copy Yarn Berry binary first (needed for yarn install)
COPY .yarn/releases/ .yarn/releases/
COPY .yarnrc.yml package.json yarn.lock ./

# Install all dependencies (cached layer — only invalidated when package.json/yarn.lock changes)
RUN yarn install --frozen-lockfile

# Copy the rest of the source
COPY . .

# Disable Nx daemon — it does not work reliably in containers
ENV NX_DAEMON=false
ENV CI=true

# Playwright starts and stops the server for each configuration.
CMD ["sh", "-c", "E2E_PRODUCTION=1 yarn run e2e:dev-ag-grid-angular && yarn run e2e:dev-ag-grid-angular"]
