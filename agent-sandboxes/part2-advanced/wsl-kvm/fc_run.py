# Drives Firecracker over its API socket. Measures: process start -> InstanceStart -> first userspace marker;
# snapshot create time; snapshot load -> next TICK; and checks tick continuity after restore.
import http.client, json, os, socket, subprocess, sys, time, shutil, statistics

W = sys.argv[1]; os.chdir(W)

class UConn(http.client.HTTPConnection):
    def __init__(self, path): super().__init__("localhost"); self.path = path
    def connect(self):
        self.sock = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM); self.sock.connect(self.path)

def api(sock, method, path, body=None):
    c = UConn(sock); c.request(method, path, json.dumps(body) if body is not None else None, {"Content-Type": "application/json"})
    r = c.getresponse(); data = r.read(); c.close()
    if r.status >= 300: raise RuntimeError(f"{method} {path} -> {r.status} {data[:200]}")

def start_fc(tag):
    sock = f"{W}/{tag}.sock"
    if os.path.exists(sock): os.remove(sock)
    log = open(f"{W}/{tag}.console", "wb")
    p = subprocess.Popen(["./firecracker", "--api-sock", sock], stdout=log, stderr=subprocess.STDOUT)
    for _ in range(200):
        if os.path.exists(sock): break
        time.sleep(0.005)
    return p, sock, f"{W}/{tag}.console"

def wait_for(path, needle, timeout=30, start=0):
    t0 = time.perf_counter()
    while time.perf_counter() - t0 < timeout:
        data = open(path, "rb").read().decode("utf8", "replace")
        i = data.find(needle, start)
        if i >= 0: return time.perf_counter(), data
        time.sleep(0.002)
    raise TimeoutError(needle)

def boot(tag, vcpus=1, mem=256):
    t_proc = time.perf_counter()
    p, sock, con = start_fc(tag)
    api(sock, "PUT", "/machine-config", {"vcpu_count": vcpus, "mem_size_mib": mem})
    api(sock, "PUT", "/boot-source", {"kernel_image_path": f"{W}/vmlinux", "boot_args": "console=ttyS0 reboot=k panic=1 pci=off 8250.nr_uarts=1 init=/probe.sh"})
    api(sock, "PUT", "/drives/rootfs", {"drive_id": "rootfs", "path_on_host": f"{W}/rootfs.ext4", "is_root_device": True, "is_read_only": False})
    t0 = time.perf_counter()
    api(sock, "PUT", "/actions", {"action_type": "InstanceStart"})
    t1, _ = wait_for(con, "FC_USERSPACE_READY")
    return p, sock, con, (t0 - t_proc) * 1000, (t1 - t0) * 1000

N = int(os.environ.get("N", "10"))
print(f"== boot: InstanceStart -> first userspace marker (N={N}, 1 vCPU, 256 MiB) ==")
cfg, boots = [], []
for i in range(N):
    p, sock, con, c, b = boot(f"b{i}"); cfg.append(c); boots.append(b); p.kill(); p.wait()
print(f"configure API calls ms: median {statistics.median(cfg):.1f}; boot ms: median {statistics.median(boots):.1f} min {min(boots):.1f} max {max(boots):.1f}")

print("== snapshot create and restore ==")
rest, creates, cont = [], [], []
for i in range(max(3, N // 2)):
    p, sock, con, _, _ = boot(f"s{i}")
    time.sleep(2.5)  # let a few ticks happen
    api(sock, "PATCH", "/vm", {"state": "Paused"})
    t = time.perf_counter()
    api(sock, "PUT", "/snapshot/create", {"snapshot_type": "Full", "snapshot_path": f"{W}/snap_state", "mem_file_path": f"{W}/snap_mem"})
    creates.append((time.perf_counter() - t) * 1000)
    seen = [l for l in open(con, "rb").read().decode().splitlines() if l.startswith("TICK")]
    last = int(seen[-1].split()[1]); p.kill(); p.wait()
    # restore in a fresh process
    p2, sock2, con2 = start_fc(f"r{i}")
    t = time.perf_counter()
    api(sock2, "PUT", "/snapshot/load", {"snapshot_path": f"{W}/snap_state", "mem_backend": {"backend_path": f"{W}/snap_mem", "backend_type": "File"}, "resume_vm": True})
    t_loaded = time.perf_counter()
    t_tick, data = wait_for(con2, "TICK")
    rest.append((t_tick - t) * 1000)
    first = int([l for l in data.splitlines() if l.startswith("TICK")][0].split()[1])
    cont.append(first > last)   # counter continued from the pre-snapshot state rather than restarting at 1
    p2.kill(); p2.wait()
print(f"snapshot create ms: median {statistics.median(creates):.1f}; mem file {os.path.getsize(f'{W}/snap_mem')//2**20} MiB")
print(f"restore: load API call -> first TICK ms: median {statistics.median(rest):.1f} min {min(rest):.1f} max {max(rest):.1f}; state continued in {sum(cont)}/{len(cont)} runs")
