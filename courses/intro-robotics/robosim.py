"""Intro to Robotics - wheeled robot simulator and task runner.

Runs inside Pyodide (loaded by worker.js), and works the same in normal Python.
The learner's code drives a simulated two-wheeled robot through the same calls
as the OpenEduBot library (bot.motorOn(3, "f", 60), bot.stop(), ...). Time only
moves forward when the code waits or talks to the robot, so every run is
deterministic and can be checked automatically. The run is recorded and played
back in 3D by viewer.js.

World coordinates: metres, x to the right, y up the screen, heading in degrees
anticlockwise from +x. Robot frame: x forward, y to the robot's left.
"""

import ast
import builtins
import json
import linecache
import math
import random
import time as _time_mod
import traceback
from contextlib import redirect_stdout, redirect_stderr

USER_FILE = "<your code>"

# ---------------------------------------------------------------- constants
DT = 0.005            # physics step (s)
CALL_COST = 0.001     # robot time used by each bot.* call (s)
REC_DT = 0.05         # recording interval for playback (s)
WHEEL_R = 0.033       # wheel radius (m)
TRACK = 0.13          # distance between the wheels (m)
W_MAX = 9.0           # wheel speed at 100% (rad/s)  -> ~0.30 m/s
TAU = 0.08            # motor response time constant (s)
DEADBAND = 0.15       # below 15% the motors can't overcome friction
TICKS_PER_REV = 40    # wheel encoder resolution
ROBOT_R = 0.08        # collision radius (m)
LIGHT_Z = 0.12        # height of light bulbs (m)
DIST_MAX = 2.0        # distance sensor range (m)
LAMP_R = 0.035        # radius of a lamp's post (m)
CONE = [math.radians(d) for d in (-20, -10, 0, 10, 20)]   # distance sensor beam

LIGHT_SENSORS = {"left": (0.065, 0.035, math.radians(35)), "right": (0.065, -0.035, math.radians(-35))}
LINE_SENSORS = {"left": (0.07, 0.012), "right": (0.07, -0.012)}
DIST_SENSORS = {"front": (0.07, 0.0, 0.0), "left": (0.0, 0.055, math.pi / 2), "right": (0.0, -0.055, -math.pi / 2)}

DEFAULT_WORLD = {
    "arena": [2.0, 2.0], "start": [0.0, 0.0, 0.0], "duration": 15,
    "lights": [], "boxes": [], "cylinders": [], "lines": [], "zones": [],
    "left_gain": 1.0, "right_gain": 1.0, "noise": 1.0, "seed": 1, "line_width": 0.025,
}


class SimOver(BaseException):
    """Raised inside the learner's code when the run's time is up."""


class Fail(Exception):
    """Raised by checkers with a learner-friendly message."""


def resolve_world(world, override=None):
    w = json.loads(json.dumps(DEFAULT_WORLD))
    for k, v in (world or {}).items():
        if k != "trials":
            w[k] = v
    for k, v in (override or {}).items():
        w[k] = v
    return w


# ---------------------------------------------------------------- geometry
def _seg_dist(px, py, ax, ay, bx, by):
    dx, dy = bx - ax, by - ay
    L2 = dx * dx + dy * dy
    t = 0.0 if L2 == 0 else max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / L2))
    cx, cy = ax + t * dx, ay + t * dy
    return math.hypot(px - cx, py - cy)


def _ray_rect(ox, oy, dx, dy, x0, y0, x1, y1):
    tmin, tmax = -1e18, 1e18
    for o, d, lo, hi in ((ox, dx, x0, x1), (oy, dy, y0, y1)):
        if abs(d) < 1e-12:
            if o < lo or o > hi:
                return None
        else:
            t1, t2 = (lo - o) / d, (hi - o) / d
            if t1 > t2:
                t1, t2 = t2, t1
            tmin, tmax = max(tmin, t1), min(tmax, t2)
            if tmin > tmax:
                return None
    if tmax < 0:
        return None
    return tmin if tmin >= 0 else 0.0


def _ray_circle(ox, oy, dx, dy, cx, cy, r):
    fx, fy = ox - cx, oy - cy
    b = fx * dx + fy * dy
    c = fx * fx + fy * fy - r * r
    disc = b * b - c
    if disc < 0:
        return None
    s = math.sqrt(disc)
    t = -b - s
    if t >= 0:
        return t
    t = -b + s
    return 0.0 if t >= 0 else None


# ---------------------------------------------------------------- simulator
class Sim:
    def __init__(self, world):
        self.w = world
        self.rng = random.Random(world.get("seed", 1))
        self.rec_rng = random.Random(1000 + int(world.get("seed", 1)))
        x, y, h = world["start"]
        self.x, self.y, self.th = float(x), float(y), math.radians(h)
        self.th0 = self.th
        self.wl = self.wr = 0.0      # wheel angular velocity
        self.al = self.ar = 0.0      # wheel angle
        self.ul = self.ur = 0.0      # motor command, -1..1
        self.t = 0.0
        self.acc = 0.0
        self.duration = float(world["duration"])
        self.over = False
        self.bump = False
        self.bumps = 0
        self.bump_times = []
        self.frames = []
        self.prints = []
        self.noise = float(world.get("noise", 1.0))
        W, H = world["arena"]
        th = 0.05
        self.rects = [
            (-W / 2 - th, H / 2, W / 2 + th, H / 2 + th), (-W / 2 - th, -H / 2 - th, W / 2 + th, -H / 2),
            (-W / 2 - th, -H / 2, -W / 2, H / 2), (W / 2, -H / 2, W / 2 + th, H / 2),
        ]
        for cx, cy, bw, bh in world.get("boxes", []):
            self.rects.append((cx - bw / 2, cy - bh / 2, cx + bw / 2, cy + bh / 2))
        self.cyls = [tuple(c) for c in world.get("cylinders", [])]
        # each lamp stands on a thin post the robot can bump into
        self.cyls += [(l[0], l[1], LAMP_R) for l in world.get("lights", [])]
        self.lines = []
        for ln in world.get("lines", []):
            pts = ln["points"] if isinstance(ln, dict) else ln
            closed = ln.get("closed", False) if isinstance(ln, dict) else False
            segs = [(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]) for i in range(len(pts) - 1)]
            if closed:
                segs.append((pts[-1][0], pts[-1][1], pts[0][0], pts[0][1]))
            self.lines.append(segs)
        self.line_half = float(world.get("line_width", 0.025)) / 2
        self.lights = [tuple(l) for l in world.get("lights", [])]
        self.next_rec = 0.0
        self.record()
        self.next_rec = REC_DT

    # -- motion
    def _target(self, u, gain):
        a = abs(u)
        if a <= DEADBAND:
            return 0.0
        return math.copysign(W_MAX * gain * (a - DEADBAND) / (1 - DEADBAND), u)

    def step(self):
        k = DT / TAU
        self.wl += (self._target(self.ul, self.w["left_gain"]) - self.wl) * k
        self.wr += (self._target(self.ur, self.w["right_gain"]) - self.wr) * k
        vl, vr = self.wl * WHEEL_R, self.wr * WHEEL_R
        v, om = (vl + vr) / 2, (vr - vl) / TRACK
        self.th += om * DT
        nx = self.x + v * math.cos(self.th) * DT
        ny = self.y + v * math.sin(self.th) * DT
        self.al += self.wl * DT
        self.ar += self.wr * DT
        front = False
        for _ in range(2):
            for x0, y0, x1, y1 in self.rects:
                cx, cy = min(max(nx, x0), x1), min(max(ny, y0), y1)
                dx, dy = nx - cx, ny - cy
                d = math.hypot(dx, dy)
                if d < ROBOT_R:
                    if d < 1e-9:  # centre inside the box: push out the shortest way
                        opts = [(nx - x0, -1, 0), (x1 - nx, 1, 0), (ny - y0, 0, -1), (y1 - ny, 0, 1)]
                        pen, ux, uy = min(opts)
                        nx += ux * (pen + ROBOT_R)
                        ny += uy * (pen + ROBOT_R)
                        nxn, nyn = ux, uy
                    else:
                        nxn, nyn = dx / d, dy / d
                        nx += nxn * (ROBOT_R - d)
                        ny += nyn * (ROBOT_R - d)
                    if -(math.cos(self.th) * nxn + math.sin(self.th) * nyn) > 0.35:
                        front = True
            for cx, cy, r in self.cyls:
                dx, dy = nx - cx, ny - cy
                d = math.hypot(dx, dy)
                if d < ROBOT_R + r:
                    nxn, nyn = (dx / d, dy / d) if d > 1e-9 else (1.0, 0.0)
                    nx = cx + nxn * (ROBOT_R + r)
                    ny = cy + nyn * (ROBOT_R + r)
                    if -(math.cos(self.th) * nxn + math.sin(self.th) * nyn) > 0.35:
                        front = True
        self.x, self.y = nx, ny
        if front and not self.bump:
            self.bumps += 1
            self.bump_times.append(round(self.t, 3))
        self.bump = front
        self.t += DT
        if self.t >= self.next_rec - 1e-9:
            self.record()
            self.next_rec += REC_DT

    def advance(self, secs):
        end = self.t + secs
        while self.t < end - 1e-9:
            if self.t >= self.duration - 1e-9:
                self.over = True
                raise SimOver()
            self.step()

    def tick(self):
        if self.over:
            raise SimOver()
        self.acc += CALL_COST
        if self.acc >= DT - 1e-12:
            self.acc -= DT
            if self.t >= self.duration - 1e-9:
                self.over = True
                raise SimOver()
            self.step()

    def finish(self, crashed):
        """After the learner's code ends, let the robot carry on as it was left."""
        if crashed:
            self.ul = self.ur = 0.0
        moving = abs(self.ul) > DEADBAND or abs(self.ur) > DEADBAND
        end = self.duration if moving else min(self.duration, self.t + 0.6)
        while self.t < end - 1e-9:
            self.step()
        if not self.frames or self.frames[-1][0] < self.t - 1e-6:
            self.record()

    # -- sensors (rng lets playback telemetry use its own noise stream)
    def _pose(self, lx, ly):
        c, s = math.cos(self.th), math.sin(self.th)
        return self.x + c * lx - s * ly, self.y + s * lx + c * ly

    def read_light(self, side, rng=None):
        rng = rng or self.rng
        lx, ly, a = LIGHT_SENSORS[side]
        sx, sy = self._pose(lx, ly)
        ang = self.th + a
        L = float(self.w.get("ambient", 0.0))
        for light in self.lights:
            px, py = light[0], light[1]
            power = light[2] if len(light) > 2 else 1.0
            dx, dy, dz = px - sx, py - sy, LIGHT_Z - 0.05
            hd = math.hypot(dx, dy)
            cos_t = 1.0 if hd < 1e-9 else (dx * math.cos(ang) + dy * math.sin(ang)) / hd
            g = ((1 + cos_t) / 2) ** 2
            L += power * g / (dx * dx + dy * dy + dz * dz + 0.01)
        v = 0.15 + 3.1 * L / (L + 1.9) + rng.gauss(0, 0.015 * self.noise)
        return round(min(3.3, max(0.0, v)), 3)

    def read_distance(self, side, rng=None):
        rng = rng or self.rng
        lx, ly, a = DIST_SENSORS[side]
        ox, oy = self._pose(lx, ly)
        best = None
        # the front ultrasonic sensor "hears" echoes from a cone; the side IR sensors are narrow beams
        for spread in (CONE if side == "front" else (0.0,)):
            dx, dy = math.cos(self.th + a + spread), math.sin(self.th + a + spread)
            for x0, y0, x1, y1 in self.rects:
                t = _ray_rect(ox, oy, dx, dy, x0, y0, x1, y1)
                if t is not None and (best is None or t < best):
                    best = t
            for cx, cy, r in self.cyls:
                t = _ray_circle(ox, oy, dx, dy, cx, cy, r)
                if t is not None and (best is None or t < best):
                    best = t
        if best is None or best > DIST_MAX:
            return 200.0
        cm = best * 100 + rng.gauss(0, (0.4 if side == "front" else 0.15) * self.noise)
        return round(min(200.0, max(2.0, cm)), 1)

    def read_line(self, side, rng=None):
        rng = rng or self.rng
        lx, ly = LINE_SENSORS[side]
        px, py = self._pose(lx, ly)
        d = 1e9
        for segs in self.lines:
            for ax, ay, bx, by in segs:
                d = min(d, _seg_dist(px, py, ax, ay, bx, by))
        s = 0.006
        cover = min(1.0, max(0.0, (self.line_half + s - d) / (2 * s)))
        v = 90 - 80 * cover + rng.gauss(0, 1.0 * self.noise)
        return round(min(100.0, max(0.0, v)), 1)

    def encoder(self, side):
        a = self.al if side == "left" else self.ar
        return int(a / (2 * math.pi) * TICKS_PER_REV)

    def heading_deg(self, rng=None):
        rng = rng or self.rng
        return round(math.degrees(self.th - self.th0) + rng.gauss(0, 0.2 * self.noise), 2)

    def record(self):
        r = self.rec_rng
        self.frames.append([
            round(self.t, 3), round(self.x, 4), round(self.y, 4), round(self.th, 4),
            round(self.al, 3), round(self.ar, 3), round(self.ul, 3), round(self.ur, 3),
            self.read_light("left", r) if self.lights else 0, self.read_light("right", r) if self.lights else 0,
            self.read_distance("front", r), self.read_distance("left", r), self.read_distance("right", r),
            self.read_line("left", r) if self.lines else 90, self.read_line("right", r) if self.lines else 90,
            1 if self.bump else 0, round(math.degrees(self.th - self.th0), 1),
            self.encoder("left"), self.encoder("right"),
        ])


# ---------------------------------------------------------------- learner API
def _side(side, allowed=("left", "right")):
    if isinstance(side, str) and side.lower() in allowed:
        return side.lower()
    raise ValueError("side should be " + " or ".join(repr(a) for a in allowed) + f", not {side!r}")


class Bot:
    """The simulated robot. Mirrors the OpenEduBot wheelBot API."""

    def __init__(self):
        self._sim = None

    def __repr__(self):
        return "<simulated wheelBot>"

    def motorOn(self, motor, direction, speed):
        s = self._sim
        s.tick()
        if motor not in (3, 4):
            raise ValueError(f"motor should be 3 (left wheel) or 4 (right wheel), not {motor!r}")
        if not isinstance(direction, str) or direction.lower() not in ("f", "r"):
            raise ValueError(f"direction should be \"f\" (forwards) or \"r\" (reverse), not {direction!r}")
        if isinstance(speed, bool) or not isinstance(speed, (int, float)) or math.isnan(speed):
            raise ValueError(f"speed should be a number from 0 to 100, not {speed!r}")
        if speed < 0 or speed > 100:
            raise ValueError(f"speed should be between 0 and 100, but it was {speed:.1f}. "
                             "Use direction \"r\" to go backwards, and clamp big values to 100.")
        u = speed / 100.0 * (1 if direction.lower() == "f" else -1)
        if motor == 3:
            s.ul = u
        else:
            s.ur = u

    def stop(self):
        self._sim.tick()
        self._sim.ul = self._sim.ur = 0.0

    def light(self, side="left"):
        self._sim.tick()
        return self._sim.read_light(_side(side))

    def distance(self, side="front"):
        self._sim.tick()
        return self._sim.read_distance(_side(side, ("front", "left", "right")))

    def line(self, side="left"):
        self._sim.tick()
        return self._sim.read_line(_side(side))

    def bumped(self):
        self._sim.tick()
        return self._sim.bump

    def encoder(self, side="left"):
        self._sim.tick()
        return self._sim.encoder(_side(side))

    def heading(self):
        self._sim.tick()
        return self._sim.heading_deg()

    def time(self):
        self._sim.tick()
        return round(self._sim.t, 3)


BOT = Bot()


def wait(seconds):
    """Let the robot carry on doing what it's doing for `seconds`."""
    if isinstance(seconds, bool) or not isinstance(seconds, (int, float)) or seconds < 0:
        raise ValueError(f"wait() needs a number of seconds (0 or more), not {seconds!r}")
    BOT._sim.advance(float(seconds))


class _TimedOut:
    """stdout replacement that remembers the robot time of each printed line."""

    def __init__(self, sim):
        self.sim = sim
        self.lines = []
        self.partial = None
        self.size = 0

    def write(self, s):
        if self.size > 20000:
            return len(s)
        self.size += len(s)
        parts = s.split("\n")
        for i, p in enumerate(parts):
            if self.partial is None:
                self.partial = [round(self.sim.t, 3), ""]
            self.partial[1] += p
            if i < len(parts) - 1:
                self.lines.append(self.partial)
                self.partial = None
        return len(s)

    def flush(self):
        pass

    def done(self):
        if self.partial is not None and self.partial[1]:
            self.lines.append(self.partial)
            self.partial = None
        text = "\n".join(l[1] for l in self.lines)
        if self.size > 20000:
            text += "\n... (output trimmed)"
        return self.lines, text


class _TimePatch:
    """Make time.sleep/time.time use robot time while the learner's code runs."""

    def __enter__(self):
        self.saved = (_time_mod.sleep, _time_mod.time, _time_mod.monotonic, _time_mod.perf_counter)
        clock = lambda: BOT._sim.t
        _time_mod.sleep = wait
        _time_mod.time = _time_mod.monotonic = _time_mod.perf_counter = clock
        self.saved_input = builtins.input
        builtins.input = _no_input
        return self

    def __exit__(self, *exc):
        _time_mod.sleep, _time_mod.time, _time_mod.monotonic, _time_mod.perf_counter = self.saved
        builtins.input = self.saved_input
        return False


def _no_input(*a, **k):
    raise RuntimeError("input() isn't available here - the robot can't type! Put values in variables instead.")


FRIENDLY = {
    "SimOver": None,
    "NameError": "Python doesn't recognise one of your names. Check the spelling (Python is case-sensitive: motorOn, not motoron) and that variables are created before they're used.",
    "SyntaxError": "Python couldn't read this line. Look for a missing bracket, quote mark, colon or comma - the real mistake is often on the line above.",
    "IndentationError": "The indentation is off. Everything inside a while, for, if or def needs to be indented by the same amount (4 spaces).",
    "TypeError": "A value of the wrong type was used, e.g. text where a number was needed, or the wrong number of arguments to a function.",
    "ValueError": "A robot command got a value it can't use - read the message above for what it expected.",
    "ZeroDivisionError": "Something was divided by zero.",
    "AttributeError": "The robot doesn't have that command. Available: motorOn, stop, light, distance, line, bumped, encoder, heading, time.",
    "RecursionError": "A function kept calling itself forever.",
}


def _format_error(exc):
    name = type(exc).__name__
    lines = []
    if isinstance(exc, SyntaxError):
        lines.append(f"Line {exc.lineno}: {name}: {exc.msg}")
        if exc.text:
            lines.append("    " + exc.text.rstrip())
    else:
        tb = traceback.extract_tb(exc.__traceback__)
        user = [f for f in tb if f.filename == USER_FILE]
        if user:
            lines.append("Traceback (from your code):")
            for f in user[-4:]:
                lines.append(f"  line {f.lineno}" + (f", in {f.name}" if f.name != "<module>" else ""))
                if f.line:
                    lines.append("    " + f.line.strip())
        lines.append(f"{name}: {exc}")
    hint = None
    for cls in type(exc).__mro__:
        if cls.__name__ in FRIENDLY:
            hint = FRIENDLY[cls.__name__]
            break
    return "\n".join(lines), hint


class Run:
    """One recorded run of the robot, as seen by checkers."""

    def __init__(self, index, label, world, sim, ns, out_lines, out_text, error, hint, script_end):
        self.index, self.label, self.world, self.sim = index, label, world, sim
        self.ns, self.prints, self.out, self.error, self.hint = ns, out_lines, out_text, error, hint
        self.frames = sim.frames
        self.bumps = sim.bumps
        self.bump_times = sim.bump_times
        self.script_end = script_end

    # convenient final state
    @property
    def x(self): return self.sim.x
    @property
    def y(self): return self.sim.y
    @property
    def heading(self): return math.degrees(self.sim.th - self.sim.th0)
    @property
    def final(self): return (self.sim.x, self.sim.y)

    def dist_to(self, p):
        return math.hypot(self.sim.x - p[0], self.sim.y - p[1])

    def min_dist_to(self, p):
        return min(math.hypot(f[1] - p[0], f[2] - p[1]) for f in self.frames)

    def time_reached(self, p, r):
        for f in self.frames:
            if math.hypot(f[1] - p[0], f[2] - p[1]) <= r:
                return f[0]
        return None

    def reached(self, p, r):
        return self.time_reached(p, r) is not None

    def path_length(self):
        return sum(math.hypot(b[1] - a[1], b[2] - a[2]) for a, b in zip(self.frames, self.frames[1:]))

    def speed_at_end(self):
        a, b = self.frames[-2], self.frames[-1]
        dt = max(b[0] - a[0], 1e-6)
        return math.hypot(b[1] - a[1], b[2] - a[2]) / dt

    def stopped(self):
        return abs(self.sim.ul) <= DEADBAND and abs(self.sim.ur) <= DEADBAND and self.speed_at_end() < 0.01

    def visited_in_order(self, points, r):
        i = 0
        for f in self.frames:
            if i < len(points) and math.hypot(f[1] - points[i][0], f[2] - points[i][1]) <= r:
                i += 1
        return i

    def front_point(self, f, ahead=0.07):
        return f[1] + ahead * math.cos(f[3]), f[2] + ahead * math.sin(f[3])

    def line_offsets(self, line_index=0, after=0.0):
        segs = self.sim.lines[line_index]
        out = []
        for f in self.frames:
            if f[0] < after:
                continue
            px, py = self.front_point(f)
            out.append(min(_seg_dist(px, py, *s) for s in segs))
        return out

    def min_clearance(self, until=None):
        """Smallest distance from the robot's edge to any wall or obstacle over the run (or up to time `until`)."""
        best = 9.9
        for f in self.frames:
            if until is not None and f[0] > until:
                break
            x, y = f[1], f[2]
            for x0, y0, x1, y1 in self.sim.rects:
                cx, cy = min(max(x, x0), x1), min(max(y, y0), y1)
                best = min(best, math.hypot(x - cx, y - cy) - ROBOT_R)
            for cx, cy, r in self.sim.cyls:
                best = min(best, math.hypot(x - cx, y - cy) - r - ROBOT_R)
        return best

    def to_json(self):
        return {"label": self.label, "world": self.world, "frames": self.frames, "prints": self.prints,
                "bumps": self.bump_times, "error": self.error, "script_end": round(self.script_end, 3)}


def _execute(code, ns):
    linecache.cache[USER_FILE] = (len(code), None, code.splitlines(True), USER_FILE)
    exec(compile(code, USER_FILE, "exec"), ns)


def _run_script(code, world, index, label):
    sim = Sim(world)
    BOT._sim = sim
    ns = {"__name__": "__main__", "bot": BOT, "wait": wait}
    random.seed(int(world.get("seed", 1)) * 7919 + index)
    out = _TimedOut(sim)
    error = hint = None
    with _TimePatch():
        try:
            with redirect_stdout(out), redirect_stderr(out):
                try:
                    _execute(code, ns)
                except SimOver:
                    pass
        except BaseException as exc:  # noqa - report everything to the learner
            error, hint = _format_error(exc)
    script_end = sim.t
    sim.over = False
    sim.finish(crashed=error is not None)
    lines, text = out.done()
    return Run(index, label, world, sim, ns, lines, text, error, hint, script_end)


# ---------------------------------------------------------------- checker kit
def _make_check_env(runs, code, base_world):
    state = {"failed": None}
    first = runs[0]

    def expect(cond, msg, r=None):
        if not cond:
            if r is not None:
                state["failed"] = r.index
                if len(runs) > 1 and r.label:
                    msg = f"[{r.label}] {msg}"
            raise Fail(msg)

    def need(name, kind=None, r=None):
        nsd = (r or first).ns
        if name not in nsd:
            raise Fail(f"I couldn't find `{name}`. Make sure you create it with exactly that name.")
        v = nsd[name]
        if kind is not None and not isinstance(v, kind):
            raise Fail(f"`{name}` should be a {getattr(kind, '__name__', kind)}, but it's a {type(v).__name__}.")
        return v

    def need_func(name):
        f = need(name)
        if not callable(f):
            raise Fail(f"`{name}` should be a function (made with def).")
        return f

    def close(a, b, tol):
        return abs(float(a) - float(b)) <= tol

    def _tree():
        try:
            return ast.parse(code)
        except SyntaxError:
            return None

    def uses(*node_names):
        t = _tree()
        return t is not None and any(type(n).__name__ in node_names for n in ast.walk(t))

    def calls(name):
        t = _tree()
        if t is None:
            return False
        for n in ast.walk(t):
            if isinstance(n, ast.Call):
                f = n.func
                if (isinstance(f, ast.Name) and f.id == name) or (isinstance(f, ast.Attribute) and f.attr == name):
                    return True
        return False

    def simulate(fn, label="", **override):
        """Run fn() on a fresh robot (e.g. to test the learner's function with different inputs)."""
        world = resolve_world(base_world, override)
        sim = Sim(world)
        BOT._sim = sim
        out = _TimedOut(sim)
        error = hint = None
        with _TimePatch():
            try:
                with redirect_stdout(out), redirect_stderr(out):
                    try:
                        fn()
                    except SimOver:
                        pass
            except BaseException as exc:  # noqa
                error, hint = _format_error(exc)
        script_end = sim.t
        sim.over = False
        sim.finish(crashed=error is not None)
        lines, text = out.done()
        r = Run(len(runs), label, world, sim, first.ns, lines, text, error, hint, script_end)
        runs.append(r)
        if error:
            state["failed"] = r.index
            raise Fail(f"[{label}] Your code raised an error: {error.splitlines()[-1]}")
        return r

    env = {
        "runs": runs, "run": first, "ns": first.ns, "out": first.out, "code": code, "Fail": Fail,
        "expect": expect, "need": need, "need_func": need_func, "close": close, "uses": uses,
        "calls": calls, "simulate": simulate, "math": math, "ROBOT_R": ROBOT_R, "bot": BOT, "wait": wait,
    }
    return env, state


def run(payload_json):
    p = json.loads(payload_json)
    code = p.get("code", "")
    check = p.get("check") or ""
    mode = p.get("mode", "run")
    base = p.get("world") or {}
    trials = base.get("trials") or [{}]
    if mode != "check":
        trials = trials[:1]
    runs = []
    for i, ov in enumerate(trials):
        world = resolve_world(base, ov)
        runs.append(_run_script(code, world, i, ov.get("label", "")))
    result = {"passed": None, "message": None, "show": 0}
    if mode == "check":
        bad = next((r for r in runs if r.error), None)
        if bad:
            result.update(passed=False, show=bad.index,
                          message="Your code raised an error" + (f" in the run '{bad.label}'" if bad.label else "") + ", so it couldn't be checked. Fix the error first.")
        else:
            env, state = _make_check_env(runs, code, base)
            try:
                exec(compile(check, "<checker>", "exec"), env)
                result.update(passed=True, message=env.get("SUCCESS") or "Task complete!")
                result["show"] = len(runs) - 1 if env.get("SHOW_LAST") else 0
            except Fail as f:
                result.update(passed=False, message=str(f), show=state["failed"] if state["failed"] is not None else 0)
            except Exception as e:
                result.update(passed=False, message=f"Something didn't behave as expected ({type(e).__name__}: {e}).")
    result["runs"] = [r.to_json() for r in runs]
    shown = runs[result["show"]]
    result["stdout"] = shown.out
    result["error"] = shown.error
    result["hint"] = shown.hint
    return json.dumps(result)
