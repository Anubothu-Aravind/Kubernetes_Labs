# Lab 5: Build a Website CRD & Operator

## Why CRDs & Operators Matter

In Lab 3, we taught a Go controller to watch built-in `Namespace` and `ConfigMap` objects. That worked, but users still had to remember a magic label (`klu.edu/managed=true`) and couldn't ask Kubernetes for a `Website` directly.

A **Custom Resource Definition (CRD)** teaches the Kubernetes API server a brand-new resource type—in our case, `Website` (`web.klu.edu/v1alpha1`)—complete with OpenAPI schema validation so invalid manifests are rejected at the door before `etcd` ever stores them. Pairing that CRD with a **Kubebuilder controller** (`WebsiteReconciler`) turns it into an **Operator**: whenever a `Website` object is created or updated, the reconcile loop wakes up automatically.

```mermaid
flowchart LR
  A["kubectl apply -f website.yaml"] --> B["kube-apiserver\n(OpenAPI CRD Validation)"]
  B -- "Invalid spec\n(empty message or replicas > 5)" --> C["Rejected immediately\n(422 Invalid)"]
  B -- "Valid Website" --> D["Stored in etcd\n(web.klu.edu/v1alpha1)"]
  D --> E["WebsiteReconciler\nReconcile(ctx, req)"]
```

---

## InLab

### Question 1: Scaffold a Kubebuilder Operator (`website-operator`), define a validated `Website` CRD (`web.klu.edu/v1alpha1`), and test CRD validation + reconciliation on a 3-node `kind` cluster.

#### Step 1: Environment & Tooling Verification
- **Why and what we are doing:** Before writing any Operator code, I verified that `go`, `docker`, `kind`, `kubectl`, and `kubebuilder` were installed and ready.
```bash
go version
kubebuilder version
kind version
kubectl version --client
```
![01_environment_verification](ScreenShots/InLab/01_environment_verification.png)

---

#### Step 2: Create & Verify the 3-Node `kind` Cluster
- **Why and what we are doing:** I spun up the 3-node `klu` cluster from `kind-3node.yaml` (one `control-plane` and two `worker` nodes) and confirmed all three nodes reached `Ready`.
```bash
kind create cluster --config Lab_5/InLab/kind-3node.yaml
kubectl config use-context kind-klu
kubectl get nodes -o wide
```
![02_cluster_ready](ScreenShots/InLab/02_cluster_ready.png)

---

#### Step 3: Initialize or Open the `website-operator` Project
- **Why and what we are doing:** Writing CRD YAML, RBAC rules, deepcopy boilerplate, and manager wiring by hand is error-prone. If you are running the existing repository code, skip `kubebuilder init` and `cd` directly into `Lab_5/InLab/website-operator`. If you are building from scratch in a new folder, initialize it with `kubebuilder init` (`cliVersion: 4.16.0`) under domain `klu.edu`.
```bash
# Option A: Use the existing repo project
cd Lab_5/InLab/website-operator

# Option B: Build from scratch in a fresh folder
# mkdir website-operator && cd website-operator
# kubebuilder init --domain klu.edu --repo example.com/website-operator
```
*Command breakdown:*
- `--domain klu.edu` — sets the API group suffix so our resource becomes `web.klu.edu/v1alpha1`.
- `--repo example.com/website-operator` — sets the Go module path in `go.mod`.

![03_kubebuilder_project_setup](ScreenShots/InLab/03_kubebuilder_project_setup.png)

---

#### Step 4: Scaffold the `Website` API & Controller
- **Why and what we are doing:** Next, I generated the `web` / `v1alpha1` / `Website` API schema and its matching reconciler boilerplate (`api/v1alpha1/website_types.go` and `internal/controller/website_controller.go`).
```bash
kubebuilder create api --group web --version v1alpha1 --kind Website
```
![04_website_api_controller_created](ScreenShots/InLab/04_website_api_controller_created.png)

---

#### Step 5: Add OpenAPI Validation Markers in `website_types.go`
- **Why and what we are doing:** Without validation rules, anyone could apply a `Website` with an empty `message` or `999` replicas. In `api/v1alpha1/website_types.go`, I added Kubebuilder markers (`MinLength=1` on `Message`, and `Minimum=1`, `Maximum=5` on `Replicas`).
```go
type WebsiteSpec struct {
	// +kubebuilder:validation:MinLength=1
	Message string `json:"message"`

	// +kubebuilder:validation:Minimum=1
	// +kubebuilder:validation:Maximum=5
	Replicas int32 `json:"replicas"`
}
```
![05_website_spec_markers](ScreenShots/InLab/05_website_spec_markers.png)

---

#### Step 6: Generate CRD Manifests & DeepCopy Code
- **Why and what we are doing:** After editing the Go markers, I ran `make manifests generate` so `controller-gen` compiled those comments into OpenAPI schema rules inside `config/crd/bases/` and updated `zz_generated.deepcopy.go`.
```bash
make manifests generate
```
![06_crd_manifest_generated](ScreenShots/InLab/06_crd_manifest_generated.png)

---

#### Step 7: Install the `Website` CRD into the Cluster
- **Why and what we are doing:** Next, I installed the generated CRD into `kind-klu` and verified that `websites.web.klu.edu` was registered as a known API resource.
```bash
make install
kubectl get crd websites.web.klu.edu
```
![07_crd_installed](ScreenShots/InLab/07_crd_installed.png)

---

#### Step 8: Experiment A – Create a Valid `Website` Resource (`website-valid.yaml`)
- **Why and what we are doing:** With the CRD installed, I applied `website-valid.yaml` (`name: home`, `message: "Welcome to KL University"`, `replicas: 2`) and confirmed Kubernetes accepted and stored it.
```yaml
apiVersion: web.klu.edu/v1alpha1
kind: Website
metadata:
  name: home
spec:
  message: "Welcome to KL University"
  replicas: 2
```
```bash
kubectl apply -f website-valid.yaml
kubectl get websites
```
![08_valid_website_created](ScreenShots/InLab/08_valid_website_created.png)

---

#### Step 9: Experiment B – Reject Out-of-Range Replicas (`website-invalid-replicas.yaml`)
- **Why and what we are doing:** To test the `Maximum=5` constraint, I applied `website-invalid-replicas.yaml` (`replicas: 9`). `kube-apiserver` rejected it immediately before it could reach `etcd`.
```bash
kubectl apply -f website-invalid-replicas.yaml
```
![09_invalid_replicas_rejected](ScreenShots/InLab/09_invalid_replicas_rejected.png)

---

#### Step 10: Experiment C – Reject Empty Message (`website-invalid-message.yaml`)
- **Why and what we are doing:** Next, I tested `website-invalid-message.yaml` (`message: ""`) against `MinLength=1`, and the API server rejected that too.
```bash
kubectl apply -f website-invalid-message.yaml
```
![10_empty_message_rejected](ScreenShots/InLab/10_empty_message_rejected.png)

---

#### Step 11: Run the `Website` Controller Locally (`make run`)
- **Why and what we are doing:** Once the CRD and validation rules were verified, I started the controller locally with `make run` using `~/.kube/config` so I could watch `WebsiteReconciler` connect to the cluster.
```bash
make run
```
![11_website_controller_running](ScreenShots/InLab/11_website_controller_running.png)

---

#### Step 12: Trigger & Observe `Reconcile()` Logs
- **Why and what we are doing:** Keeping `make run` active in Terminal 1, I used Terminal 2 to edit `spec.message` in `website-valid.yaml` (re-applying an unchanged file won't trigger a new update) and re-applied it. `WebsiteReconciler.Reconcile` immediately printed `"Reconciling Website"` with `"name"` and `"namespace"`. Note that this starter `Reconcile()` only logs—`replicas: 2` does not create Pods yet.
```bash
kubectl apply -f website-valid.yaml
```
![12_reconcile_triggered](ScreenShots/InLab/12_reconcile_triggered.png)

---

### Summary: `Website` CRD & Validation Rules

| Manifest | `spec.message` | `spec.replicas` | API Server Result | Controller Action |
| :--- | :--- | :--- | :--- | :--- |
| `website-valid.yaml` | `"Welcome to KL University"` | `2` | Accepted (`websites.web.klu.edu/home` created) | `Reconcile()` logs `"Reconciling Website"` |
| `website-invalid-replicas.yaml` | `"Testing validation"` | `9` | Rejected (`spec.replicas` > `5`) | Not invoked |
| `website-invalid-message.yaml` | `""` | `2` | Rejected (`spec.message` length < `1`) | Not invoked |

---

### Cleanup

Delete the sample resource, stop `make run` with `Ctrl+C`, and uninstall the CRD when finished:
```bash
kubectl delete website home --ignore-not-found
make uninstall
```

---

## PostLab

### Exercise 1: Add an Optional `URL` Field to `WebsiteSpec`
- **Task:** Add an optional `URL` string field (with `+optional` and a validation marker) to `WebsiteSpec` in `api/v1alpha1/website_types.go`, regenerate the CRD with `make manifests generate`, reinstall it (`make install`), and verify with `kubectl explain website.spec`.

### Exercise 2: Update `WebsiteStatus.Conditions` in `Reconcile()`
- **Task:** Update `WebsiteReconciler.Reconcile()` in `internal/controller/website_controller.go` to fetch the `Website` object and write a `Ready` condition to `status.conditions` using `r.Status().Update(...)`, then verify with `kubectl get website home -o yaml`.
