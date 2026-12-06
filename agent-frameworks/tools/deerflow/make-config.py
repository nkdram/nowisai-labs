"""Builds a DeerFlow config.yaml from the repo's config.example.yaml with one OpenRouter model
and a sandbox mount for the shared-task folder. The key stays as $OPENROUTER_API_KEY (resolved at runtime)."""
import sys, re, pathlib
example, out, work, model = sys.argv[1:5]
text = pathlib.Path(example).read_text(encoding="utf-8")
entry = f"""models:
  - name: or-flash
    display_name: OpenRouter {model}
    use: langchain_openai:ChatOpenAI
    model: {model}
    base_url: https://openrouter.ai/api/v1
    api_key: $OPENROUTER_API_KEY
    request_timeout: 600.0
    max_retries: 2
    max_tokens: 8192
    context_window: 1000000
    supports_vision: false
    supports_thinking: false
"""
text = re.sub(r"^models:\s*$", entry.rstrip(), text, count=1, flags=re.M)
mount = f"""  mounts:
    - host_path: {pathlib.Path(work).resolve().as_posix()}
      container_path: /mnt/work
      read_only: false
"""
text = re.sub(r"^(sandbox:\s*\n  use: deerflow\.sandbox\.local:LocalSandboxProvider\s*\n)", r"\1" + mount.replace("\\", "/"), text, count=1, flags=re.M)
pathlib.Path(out).write_text(text, encoding="utf-8")
print("wrote", out)
