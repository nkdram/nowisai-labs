# bubblewrap and nsjail

`./run.sh` (needs Docker) builds a small Ubuntu image with bubblewrap and nsjail 3.4 (the nsjail build takes a while), then runs `inside.sh` in a privileged container: start-up cost, host-file visibility, network, memory cap. Results: `out.txt` and `../../results.md`.
Privileged mode is only so the tools can create namespaces inside the container; the point of the test is the tools, not the container.
