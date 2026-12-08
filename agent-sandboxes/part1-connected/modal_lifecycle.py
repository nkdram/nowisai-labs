# NOT RUN: needs a Modal account (`modal setup`). Code from Modal's Sandbox guide, checked 2026-12-07.
import modal

app = modal.App.lookup("agent-sandboxes", create_if_missing=True)
sb = modal.Sandbox.create(app=app)          # default lifetime 5 minutes, up to 24 hours via timeout=
p = sb.exec("python", "-c", "print(2 + 2)", timeout=3)
print(p.stdout.read())
sb.terminate()
