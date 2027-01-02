---
sidebar_position: 2
title: "Code Style"
description: "Coding conventions and style guidelines for contributors."
---

# Code Style

To maintain consistency across the CodeSarthi codebase, please adhere to the following style guidelines when contributing.

## General Principles

- **Clarity over cleverness**: Write code that is easy to read and understand.
- **Consistency**: Follow the patterns already established in the file or module you are editing.
- **No warnings**: Your code should pass all linting and type checks without warnings.

## Backend (Node.js/Express)

- **No semicolons**: The backend codebase strictly avoids semicolons at the end of lines.
- **Variable declarations**: Use `const` by default. Use `let` only if the variable's value needs to be reassigned. Never use `var`.
- **Async/Await**: Prefer `async/await` over raw Promise `.then()` chains.
- **Destructuring**: Use object and array destructuring for imports and function parameters.
- **Comments**: Comment the *why*, not the *what*. If the code is complex, explain the business logic or edge cases.

### Architecture Rules
- **Models**: Mongoose schemas only. No business logic.
- **Routes**: Define endpoints and middleware chains. Delegate request handling to Controllers.
- **Controllers**: Handle HTTP request parsing, call Services, and return HTTP responses.
- **Services**: Contain the core business logic. Agnostic to HTTP requests (do not pass `req` or `res` to services).

## Frontend (React/Vite)

- **Components**: Use functional components and React Hooks. Do not use class components.
- **Styling**: Use Tailwind CSS utility classes for styling. Avoid writing custom CSS unless absolutely necessary (and if so, use CSS modules).
- **State Management**: Use Redux Toolkit for global state. Use local `useState` for component-level UI state.
- **File Structure**: 
  - `Pages/` for top-level route components.
  - `components/` for reusable UI components.
  - `utils/` for helper functions.

## Commits and PRs

- Branch names should follow the `type/description` format (e.g., `feat/add-issue-labels`, `fix/login-crash`).
- Commit messages must follow the [Conventional Commits](https://www.conventionalcommits.org/) specification.
