ARG NODE_VERSION=24

# Base image to use
FROM node:${NODE_VERSION}-alpine AS builder

# Set PNPM version
ARG PNPM_VERSION=10.34.3

# Set the working directory
WORKDIR /crownicles/Core

# Setup PNPM
RUN npm install --global corepack@latest
RUN corepack enable
RUN corepack use pnpm@"${PNPM_VERSION}"

# Copy files in the workdir
COPY ./Core/package.json ./Core/pnpm-lock.yaml ./Core/tsconfig.json ./
COPY ./Core/patches ./patches
# Create the config directory
RUN mkdir config

# Install all dependencies (including devDependencies for typescript compilation)
RUN pnpm install --frozen-lockfile

# Copy the lib
RUN mkdir ../Lib
COPY ./Lib/package.json ./Lib/pnpm-lock.yaml ../Lib/
COPY ./Lib/patches ../Lib/patches
COPY ./Lib/src ../Lib/src

# Copy the source code
COPY ./Core/src ./src
COPY ./Core/resources ./resources

# Install all lib dependencies (including devDependencies for typescript compilation)
WORKDIR /crownicles/Lib
RUN pnpm install --frozen-lockfile
WORKDIR /crownicles/Core

# Compile the source code
RUN pnpm run tsc

FROM node:${NODE_VERSION}-alpine

# Set PNPM version
ARG PNPM_VERSION=10.34.3

WORKDIR /crownicles

# Setup PNPM
RUN npm install --global corepack@latest
RUN corepack enable
RUN corepack use pnpm@"${PNPM_VERSION}"

# Copy files in the workdir
COPY ./Core/package.json ./Core/pnpm-lock.yaml ./Core/tsconfig.json ./
COPY ./Core/patches ./patches
# Create the directories
RUN mkdir config resources

# Install the dependencies
RUN pnpm install --prod --frozen-lockfile

# Copy the built app from the builder
COPY --from=builder /crownicles/Core/dist ./dist
COPY --from=builder /crownicles/Core/resources ./resources

# Documentation given to Claude by the /ai test command, read at the same relative path as in the repository
COPY ./skills/commandes-test-crownicles /skills/commandes-test-crownicles

# Setup permissions
RUN mkdir -p /.cache/node/corepack
RUN chmod -R 777 /.cache/node/corepack
RUN chmod o+rx /root

# Install wget for healthcheck and refresh the system CA bundle (distrusts the compromised eMudhra intermediates)
RUN apk upgrade --no-cache ca-certificates-bundle && apk add --no-cache wget

# Healthcheck
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD wget -qO- http://localhost:10123/health || exit 1

# Command used to start the app
CMD [ "pnpm", "dockerStart" ]