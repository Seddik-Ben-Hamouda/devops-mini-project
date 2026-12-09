<h1 align="center">Task Manager</h1>

<p align="center">
  <strong>Three-tier DevOps mini-project | Lab 5</strong><br>
  A React application, Node.js API, and PostgreSQL database—containerized with Docker,
  orchestrated with Kubernetes, and delivered through GitHub Actions.
</p>

## Contents

- [Overview](#overview)
- [Architecture](#architecture)
- [Project structure](#project-structure)
- [Run locally with Docker Compose](#run-locally-with-docker-compose)
- [Run tests](#run-tests)
- [Deploy to Kubernetes](#deploy-to-kubernetes)
- [CI/CD with GitHub Actions](#cicd-with-github-actions)
- [Lab demonstration](#lab-demonstration)
- [Team workflow and attribution](#team-workflow-and-attribution)
- [Security notes](#security-notes)

## Overview

This project demonstrates a containerized, three-tier task manager:

| Tier | Technology | Purpose |
| --- | --- | --- |
| Frontend | React, Vite, and Nginx | User interface; Nginx forwards `/api` requests to the backend |
| Backend | Node.js, Express, and `pg` | Health checks and task API |
| Database | PostgreSQL 15 | Persistent task storage |

The Kubernetes setup includes a PostgreSQL StatefulSet with persistent storage, three backend replicas, and a frontend service.

## Architecture

```mermaid
flowchart LR
    Browser --> Frontend["React frontend<br/>Nginx"]
    Frontend -->|" /api "| Backend["Node.js / Express API"]
    Backend --> PostgreSQL[("PostgreSQL 15")]
    GitHub["GitHub Actions"] -->|"Build and push"| DockerHub["Docker Hub"]
    GitHub -->|"kubectl apply"| Kubernetes["Kubernetes / Minikube"]
```

## Project structure

| Path | Contents |
| --- | --- |
| `frontend/` | React + Vite application and Nginx container |
| `backend/` | Express API, PostgreSQL access, health endpoints, and tests |
| `k8s/` | Namespace, PostgreSQL, backend, and frontend manifests |
| `.github/workflows/` | CI/CD workflow |
| `docker-compose.yml` | Local three-service setup |

## Run locally with Docker Compose

From the project directory, use PowerShell:

```powershell
Copy-Item .env.example .env
```

Edit `.env` and replace the placeholder `POSTGRES_PASSWORD` with a local password. Then start the app:

```powershell
docker compose up --build
```

- Frontend: <http://localhost:8080>
- Backend health check: <http://localhost:3000/health>

Stop the services with **Ctrl+C**. If needed, remove the containers with `docker compose down`.

## Run tests

Run these commands from the project directory:

```powershell
npm --prefix backend ci
npm --prefix backend test
npm --prefix frontend ci
npm --prefix frontend run build
```

The backend tests use an in-memory repository and do not require PostgreSQL.

## Deploy to Kubernetes

These instructions use Minikube with Docker Desktop on Windows.

### 1. Start Minikube and build the images

```powershell
minikube start --driver=docker
minikube image build -t taskmanager-backend:v1 .\backend
minikube image build -t taskmanager-frontend:v1 .\frontend
```

### 2. Create the namespace and database secret

Apply the namespace:

```powershell
kubectl apply -f k8s/00-namespace.yaml
```

Create the Kubernetes secret **once**, using the values in your local `.env` file:

```powershell
kubectl create secret generic postgres-secret --namespace taskmanager --from-env-file=.env
```

If `postgres-secret` already exists, skip this command. Never commit `.env` or paste its values into a public place.

### 3. Apply the manifests and check the rollout

```powershell
kubectl apply -f k8s/
kubectl get pods -n taskmanager
kubectl rollout status deployment/backend -n taskmanager
kubectl rollout status deployment/frontend -n taskmanager
```

Open the frontend:

```powershell
minikube service frontend -n taskmanager --url
```

On Windows, keep that terminal open while using the printed URL. The frontend service is also configured on NodePort `30080`.

## CI/CD with GitHub Actions

The workflow in `.github/workflows/ci.yml` runs:

1. **Test:** backend tests and frontend production build.
2. **Build and push:** on pushes to `main`, build both Docker images and push commit-SHA and `latest` tags to Docker Hub.
3. **Deploy:** apply the Kubernetes manifests and wait for the backend and frontend rollouts.

Before using the workflow:

- Add repository secrets named `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN`. Use a Docker Hub access token, not your account password.
- Create the Docker Hub repositories `taskmanager-backend` and `taskmanager-frontend`.
- Keep Minikube running and the self-hosted GitHub Actions runner online. The runner must have the `minikube` label, `kubectl` access to the cluster, and Bash available.

The `deploy-azure` job is retained for the earlier lab but disabled unless the repository variable `AZURE_DEPLOY_ENABLED` is set to `true`. Azure credentials are not required for this project.

## Lab demonstration

### Scale the backend

```powershell
kubectl scale deployment backend --replicas=5 -n taskmanager
kubectl get deployment backend -n taskmanager
kubectl scale deployment backend --replicas=3 -n taskmanager
```

### Demonstrate a rolling update

After making a backend change, build a new image tag and update the Deployment:

```powershell
minikube image build -t taskmanager-backend:v2 .\backend
kubectl set image deployment/backend backend=taskmanager-backend:v2 -n taskmanager
kubectl rollout status deployment/backend -n taskmanager
```

Optional rollback:

```powershell
kubectl rollout undo deployment/backend -n taskmanager
```

### Additional orchestration checks

Delete one backend pod and watch Kubernetes replace it:

```powershell
kubectl get pods -l app=backend -n taskmanager
kubectl delete pod <backend-pod-name> -n taskmanager
kubectl get pods -l app=backend -n taskmanager --watch
```

PostgreSQL data is stored on a persistent volume. Deleting the `postgres-0` pod lets you observe the StatefulSet recreate it:

```powershell
kubectl delete pod postgres-0 -n taskmanager
kubectl get pods -n taskmanager --watch
```

The backend exposes `/health`, `/ready`, and `/metrics` endpoints.

## Team workflow and attribution

- Protect `main`: no direct pushes, require one review, and require the `test` job to pass.
- Use one issue and one `feat/...` branch per task; merge changes through pull requests.
- Rotate reviews among team members.

The initial scaffold (application, Dockerfiles, manifests, and first workflow) was prototyped by one team member with help from Claude and imported as the first commit. Later changes are made by the team through pull requests.

## Security notes

- `.env` is ignored by Git. Commit `.env.example` only, and use your own local password in `.env`.
- The Kubernetes `postgres-secret` is created locally and is not stored in the repository.
- Do not put Docker Hub access tokens, database passwords, or other credentials in source files or commit history.
