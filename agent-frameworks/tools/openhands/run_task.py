"""OpenHands Software Agent SDK 1.66.0 on the shared task: LocalWorkspace (no Docker),
default tools (terminal, file editor, task tracker), OpenRouter model via LiteLLM.
The key comes from env LLM_API_KEY (set by lib/with-key.mjs); it is never printed."""
import json, os, sys, time
from openhands.sdk import LLM, Agent, Conversation, Tool
from openhands.sdk.event import ActionEvent, ObservationEvent, MessageEvent
from openhands.tools.file_editor import FileEditorTool
from openhands.tools.task_tracker import TaskTrackerTool
from openhands.tools.terminal import TerminalTool

work, task_file = sys.argv[1], sys.argv[2]
model = os.getenv("LLM_MODEL", "openrouter/deepseek/deepseek-v4-flash")
t0 = time.time()
llm = LLM(model=model, api_key=os.environ["LLM_API_KEY"], usage_id="agent")
agent = Agent(llm=llm, tools=[Tool(name=TerminalTool.name), Tool(name=FileEditorTool.name), Tool(name=TaskTrackerTool.name)])
events = []
def on_event(e):
    events.append(e)
    if isinstance(e, ActionEvent):
        print(f"[{time.time()-t0:6.1f}s] action  {e.tool_name}  risk={getattr(e,'security_risk',None)}", flush=True)
    elif isinstance(e, ObservationEvent):
        print(f"[{time.time()-t0:6.1f}s] observe {e.tool_name}", flush=True)
conv = Conversation(agent=agent, workspace=work, callbacks=[on_event], persistence_dir=os.path.join(work, "..", "conv"))
print(f"[{time.time()-t0:6.1f}s] conversation ready", flush=True)
conv.send_message(open(task_file, encoding="utf-8").read())
conv.run()
m = llm.metrics
usage = m.accumulated_token_usage
summary = {
  "status": str(conv.state.execution_status),
  "actions": [e.tool_name for e in events if isinstance(e, ActionEvent)],
  "llm_calls": len(m.costs) if m.costs else None,
  "tokens": {"input": usage.prompt_tokens, "output": usage.completion_tokens, "cacheRead": usage.cache_read_tokens} if usage else None,
  "costUSD": round(m.accumulated_cost, 6),
  "wallSec": round(time.time() - t0, 1),
}
print("SUMMARY " + json.dumps(summary))
