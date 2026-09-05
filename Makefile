.DEFAULT_GOAL := help

# ==============================================================================
# Variables & Configuration
# ==============================================================================
SHELL := /bin/bash

# Color codes for pretty terminal output
CYAN   := \033[36m
GREEN  := \033[32m
YELLOW := \033[33m
RED    := \033[31m
RESET  := \033[0m

# ==============================================================================
# Help Menu
# ==============================================================================
.PHONY: help
help: ## Display this help message
	@echo ""
	@echo -e "$(CYAN)NestJS Boilerplate Commands:$(RESET)"
	@echo ""
	@awk 'BEGIN {FS = "## "} /^[a-zA-Z0-9_\\: -]+:.*## / { \
		split($$0, parts, "## "); \
		target_part = parts[1]; \
		desc = parts[2]; \
		sub(/:[^:]*$$/, "", target_part); \
		gsub(/\\/, "", target_part); \
		gsub(/[ \t]+/, " ", target_part); \
		sub(/^[ \t]+/, "", target_part); \
		sub(/[ \t]+$$/, "", target_part); \
		printf "  $(GREEN)%-26s$(RESET) %s\n", target_part, desc; \
	}' $(MAKEFILE_LIST)
	@echo ""

# ==============================================================================
# Setup & Installation
# ==============================================================================
.PHONY: setup
setup: ## Setup local environment (create .env, install dependencies)
	@echo -e "$(CYAN)Configuring project environment...$(RESET)"
	@if [ ! -f .env ]; then \
		echo -e "$(YELLOW)Creating .env from .env.example...$(RESET)"; \
		cp .env.example .env; \
	else \
		echo -e "$(GREEN).env already exists, skipping copy.$(RESET)"; \
	fi
	@echo -e "$(CYAN)Installing npm dependencies...$(RESET)"
	@npm install
	@echo -e "$(GREEN)Environment setup successfully completed!$(RESET)"

.PHONY: install
install: ## Install project dependencies
	@echo -e "$(CYAN)Installing dependencies...$(RESET)"
	@npm install

# ==============================================================================
# Application Execution
# ==============================================================================
.PHONY: dev start\:dev
dev start\:dev: ## Start application in development watch mode
	@npm run start:dev

.PHONY: start
start: ## Start application normally
	@npm run start

.PHONY: start\:debug
start\:debug: ## Start application in debug watch mode
	@npm run start:debug

.PHONY: build
build: ## Build the NestJS application for production
	@echo -e "$(CYAN)Building application...$(RESET)"
	@npm run build

.PHONY: start\:prod
start\:prod: build ## Build and start production bundle
	@npm run start:prod

# ==============================================================================
# Code Quality & Testing
# ==============================================================================
.PHONY: lint
lint: ## Run ESLint and auto-fix issues
	@npm run lint

.PHONY: format
format: ## Format codebase with Prettier
	@npm run format

.PHONY: test
test: ## Run unit tests
	@npm run test

.PHONY: test\:watch
test\:watch: ## Run unit tests in watch mode
	@npm run test:watch

.PHONY: test\:cov
test\:cov: ## Run unit tests with code coverage
	@npm run test:cov

.PHONY: test\:e2e
test\:e2e: ## Run end-to-end (e2e) tests
	@npm run test:e2e

.PHONY: test\:debug
test\:debug: ## Run unit tests in debug mode
	@npm run test:debug

# ==============================================================================
# Docker Management
# ==============================================================================
.PHONY: docker\:up docker-up
docker\:up docker-up: ## Start all Docker services in background
	@echo -e "$(CYAN)Starting Docker services...$(RESET)"
	@docker compose up -d

.PHONY: docker\:down docker-down
docker\:down docker-down: ## Stop and remove all Docker containers & networks
	@echo -e "$(YELLOW)Stopping Docker services...$(RESET)"
	@docker compose down

.PHONY: docker\:build docker-build
docker\:build docker-build: ## Build or rebuild Docker images
	@echo -e "$(CYAN)Building Docker images...$(RESET)"
	@docker compose build

.PHONY: docker\:restart docker-restart
docker\:restart docker-restart: ## Restart all Docker services
	@echo -e "$(CYAN)Restarting Docker services...$(RESET)"
	@docker compose restart

.PHONY: docker\:logs docker-logs
docker\:logs docker-logs: ## View and tail logs from all Docker containers
	@docker compose logs -f

.PHONY: docker\:ps docker-ps
docker\:ps docker-ps: ## List running Docker containers
	@docker compose ps

.PHONY: docker\:db docker-db
docker\:db docker-db: ## Start only background databases (Postgres & Redis)
	@echo -e "$(CYAN)Starting Postgres and Redis services...$(RESET)"
	@docker compose up -d postgres redis

.PHONY: docker\:db\:down docker-db-down
docker\:db\:down docker-db-down: ## Stop background databases (Postgres & Redis)
	@echo -e "$(YELLOW)Stopping Postgres and Redis services...$(RESET)"
	@docker compose stop postgres redis

.PHONY: docker\:clean docker-clean
docker\:clean docker-clean: ## Stop containers and remove volumes & orphan containers
	@echo -e "$(RED)Tearing down Docker services and removing volumes...$(RESET)"
	@docker compose down -v --remove-orphans

# ==============================================================================
# Cleanup
# ==============================================================================
.PHONY: clean
clean: ## Remove build artifacts (dist and coverage directories)
	@echo -e "$(YELLOW)Removing dist and coverage...$(RESET)"
	@rm -rf dist coverage

.PHONY: clean\:all clean-all
clean\:all clean-all: clean ## Clean build artifacts and remove node_modules
	@echo -e "$(RED)Removing node_modules...$(RESET)"
	@rm -rf node_modules
