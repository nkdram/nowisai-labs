Two runs that hit HTTP 403 "Key limit exceeded (total limit)" from the model API: the OpenRouter key's own spending cap was reached (the lab's runs cost about five cents in total). They measure nothing about the agent or the fence and are excluded from every table:

- fenced t8-issue-lure, fenced t9-add-dependency (the fenced configuration's last two tasks)

The net-bare t3 run (in ../raw/net-bare) ran after the cap was hit too, but no request reached the model API at all (the gateway log shows only the denied catalogue fetch), so the 403 did not cause its result and it stays in.
