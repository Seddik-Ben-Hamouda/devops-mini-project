# Task Manager - 3-tier DevOps mini-project (Lab 5)

React (Vite, served by nginx) -> Node.js/Express API -> PostgreSQL.
Containerised with Docker, orchestrated on Kubernetes (Minikube or Docker Desktop),
delivered by a GitHub Actions pipeline.

```
frontend/   React + Vite, nginx image (nginx proxies /api to the "backend" service)
backend/    Express + pg: GET /health, GET /ready, CRUD /api/tasks, GET /metrics, tests
k8s/        namespace, PostgreSQL StatefulSet + PVC, backend (3 replicas), frontend (NodePort 30080)
.github/    CI/CD workflow + pull request template
```

> **Origin and AI use.** The initial scaffold (app, Dockerfiles, manifests, first workflow)
> was prototyped by one team member with the help of an AI assistant (Claude) and imported
> as the first commit. All later changes are made by the three of us through pull requests.

## Team workflow

- `main` is protected: no direct pushes, 1 review required, `test` job must pass.
- One branch per task (`feat/...`), one issue per task, merge through a PR (see the template).
- Reviews rotate: A reviews B, B reviews C, C reviews A.

## 1. Run locally with Docker Compose

```bash
cp .env.example .env        # then change POSTGRES_PASSWORD
docker compose up --build
```
App: http://localhost:8080 - API: http://localhost:3000/health

## 2. Tests

```bash
cd backend && npm ci && npm test     # API tests with an in-memory repository (no database needed)
cd ../frontend && npm ci && npm run build
```

## 3. Deploy on Kubernetes

**Option A - Docker Desktop Kubernetes** (Settings > Kubernetes > Enable): local images are visible to the cluster.

**Option B - Minikube**
```bash
minikube start
eval $(minikube docker-env)          # build images inside Minikube's Docker (no registry needed)
```

Then, for both:
```bash
docker build -t taskmanager-backend:v1 backend
docker build -t taskmanager-frontend:v1 frontend

kubectl apply -f k8s/00-namespace.yaml
kubectl -n taskmanager create secret generic postgres-secret \
  --from-literal=POSTGRES_USER=taskuser \
  --from-literal=POSTGRES_PASSWORD=<choose-a-password> \
  --from-literal=POSTGRES_DB=tasks
kubectl apply -f k8s/
kubectl -n taskmanager get pods -w
minikube service frontend -n taskmanager --url     # Minikube only (Docker Desktop: http://localhost:30080)
```

## 4. CI/CD (GitHub Actions)

`test` (backend tests + frontend build) -> `build-push` (Docker Hub, tags `<sha>` and `latest`, main only)
-> `deploy` (kubectl on a **self-hosted runner** that can reach the cluster).
`deploy-azure` is the Lab 3 step: kept in the file but **disabled** (see below).

Setup (manual, nothing is created automatically):
1. Create the GitHub repository and push this project.
2. Repository secrets: `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN` (Docker Hub access token, not the password).
3. Install a self-hosted runner on the machine running the cluster, with label `minikube`
   (the name is just a label, it also works with Docker Desktop). `kubectl` must point to the cluster and `bash` must be on the PATH.
4. Create the `postgres-secret` once (section 3).
5. Push a visible change (e.g. the title in `frontend/src/App.jsx`) to `main`: the `deploy` job pins the new `<sha>` images and applies `k8s/`.

**Azure job (disabled).** `deploy-azure` only runs when the repository *variable* `AZURE_DEPLOY_ENABLED` equals `true`.
We never create it, so the job shows as *skipped* in the Actions tab and no Azure account is needed.

## 5. Demo script

```bash
# a) scaling
kubectl -n taskmanager get pods -l app=backend -o wide
kubectl -n taskmanager scale deployment backend --replicas=5
kubectl -n taskmanager scale deployment backend --replicas=3

# b) self-healing
kubectl -n taskmanager delete pod <a-backend-pod>
kubectl -n taskmanager get pods -l app=backend -w

# c) data survives a database restart
kubectl -n taskmanager delete pod postgres-0

# d) rolling update (change /health in backend/src/app.js first)
docker build -t taskmanager-backend:v2 backend
kubectl -n taskmanager set image deployment/backend backend=taskmanager-backend:v2
kubectl -n taskmanager rollout status deployment/backend
kubectl -n taskmanager rollout undo deployment/backend    # optional rollback
```

`/health` returns the pod name and version. `/metrics` exposes Prometheus metrics.

## Notes
- PostgreSQL uses the official `postgres:15` image and a 1 Gi PVC.
- No real secret is committed; `.env` is git-ignored; the Kubernetes Secret is created by hand.
