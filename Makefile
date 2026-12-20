.PHONY: help install dev build typecheck preview clean vercel-link vercel-dev vercel-build deploy deploy-prod

.DEFAULT_GOAL := help

NPM    ?= npm
VERCEL ?= npx vercel

help: ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-14s\033[0m %s\n", $$1, $$2}'

node_modules: package.json package-lock.json
	$(NPM) ci
	@touch node_modules

install: node_modules ## Install dependencies (npm ci)

dev: node_modules ## Start Vite dev server
	$(NPM) run dev

typecheck: node_modules ## Type-check with tsc
	npx tsc --noEmit

build: node_modules ## Typecheck + production build to dist/
	$(NPM) run build

preview: build ## Preview the production build locally
	$(NPM) run preview

clean: ## Remove build output
	rm -rf dist

vercel-link: ## Link this directory to a Vercel project
	$(VERCEL) link

vercel-dev: ## Run the project through `vercel dev`
	$(VERCEL) dev

vercel-build: ## Build locally the way Vercel does
	$(VERCEL) build

deploy: ## Deploy a preview to Vercel
	$(VERCEL) deploy

deploy-prod: ## Deploy to Vercel production
	$(VERCEL) deploy --prod
