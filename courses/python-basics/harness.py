# Getting to Grips with Python - in-browser task runner.
# Loaded once into Pyodide by worker.js. Every run gets a fresh namespace,
# captured stdout, Jupyter-style display of the last expression, any
# matplotlib figures as PNGs, and (in "check" mode) the task's checker.

import ast
import base64
import builtins
import io
import json
import linecache
import sys
import traceback
import warnings
from contextlib import redirect_stdout, redirect_stderr

USER_FILE = "<your code>"


class Fail(Exception):
    """Raised by checkers with a learner-friendly message."""


def _no_input(*args, **kwargs):
    raise RuntimeError("input() isn't available in the browser course - "
                       "put the value straight into a variable instead.")


def _prepare_matplotlib():
    import os
    os.environ["MPLBACKEND"] = "Agg"
    import matplotlib
    matplotlib.use("Agg", force=True)
    import matplotlib.pyplot as plt
    plt.show = lambda *a, **k: None
    plt.close("all")
    warnings.filterwarnings("ignore", message=".*non-interactive.*")
    return plt


def _wants_matplotlib(*sources):
    return any("matplotlib" in s or "plt." in s for s in sources if s)


FRIENDLY = {
    "NameError": "Python doesn't recognise one of your names. Check the spelling (Python is case-sensitive) and that the variable is created before it is used.",
    "SyntaxError": "Python couldn't read this line. Look for a missing bracket, quote mark, colon or comma - the real mistake is often on the line above.",
    "IndentationError": "The indentation (spaces at the start of a line) is off. Lines inside an if, for or def need to be indented by the same amount - 4 spaces is the convention.",
    "TypeError": "An operation got a value of the wrong type, e.g. adding a number to a string. print(type(x)) helps to see what you have.",
    "KeyError": "That key or column name doesn't exist. Names must match exactly, including capitals and spaces - try print(df.columns) or print(my_dict.keys()).",
    "IndexError": "You asked for a position that's past the end. Remember Python counts from 0, so the last item of a 5-item list is [4] (or [-1]).",
    "ZeroDivisionError": "Something was divided by zero - check the value you're dividing by.",
    "AttributeError": "That object doesn't have the method or attribute you asked for. Check the spelling, and what type the object is.",
    "ModuleNotFoundError": "That module isn't available. In this course you can use numpy, pandas and matplotlib.",
    "FileNotFoundError": "File not found. The files available are plant_growth_data.csv, plant_growth_sunlight_data.csv and datalog.csv.",
    "ValueError": "A function got a value it couldn't use - check the arguments you passed in.",
}


def _format_error(exc):
    name = type(exc).__name__
    lines = []
    if isinstance(exc, SyntaxError):
        lines.append(f"Line {exc.lineno}: {name}: {exc.msg}")
        if exc.text:
            lines.append("    " + exc.text.rstrip())
            if exc.offset:
                lines.append("    " + " " * max(exc.offset - 1, 0) + "^")
    else:
        tb = traceback.extract_tb(exc.__traceback__)
        user = [f for f in tb if f.filename == USER_FILE]
        if user:
            lines.append("Traceback (from your code):")
            for f in user:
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


def _display_value(value):
    """Jupyter-style rich display of the final expression, if it's worth showing."""
    if value is None:
        return None
    mod = type(value).__module__ or ""
    if mod.startswith("matplotlib"):
        return None
    if isinstance(value, (list, tuple)) and value and (type(value[0]).__module__ or "").startswith("matplotlib"):
        return None
    if mod.startswith("pandas") and hasattr(value, "to_html"):
        try:
            if hasattr(value, "to_frame") and not hasattr(value, "columns"):
                return {"kind": "html", "data": value.to_frame().to_html(max_rows=20, classes="df"), "text": repr(value)}
            return {"kind": "html", "data": value.to_html(max_rows=20, classes="df"), "text": repr(value)}
        except Exception:
            pass
    return {"kind": "text", "data": repr(value)}


def _execute(code, ns):
    """Run user code; if the final statement is an expression, return its value."""
    linecache.cache[USER_FILE] = (len(code), None, code.splitlines(True), USER_FILE)
    tree = ast.parse(code, USER_FILE, "exec")
    last_expr = None
    if tree.body and isinstance(tree.body[-1], ast.Expr):
        last_expr = ast.Expression(tree.body.pop().value)
    exec(compile(tree, USER_FILE, "exec"), ns)
    if last_expr is not None:
        return eval(compile(last_expr, USER_FILE, "eval"), ns)
    return None


def _collect_figures(plt):
    figs = [plt.figure(n) for n in plt.get_fignums()]
    images = []
    for fig in figs:
        buf = io.BytesIO()
        fig.savefig(buf, format="png", dpi=90, bbox_inches="tight")
        images.append(base64.b64encode(buf.getvalue()).decode("ascii"))
    return figs, images


# ---------------------------------------------------------------- checker kit
_TYPE_NAMES = {
    "ndarray": "a NumPy array (try np.array(...) or .to_numpy())",
    "DataFrame": "a pandas DataFrame (a table)",
    "Series": "a pandas Series (a single column)",
    "int": "an int (whole number)", "float": "a float (decimal number)",
    "str": "a str (text)", "list": "a list", "dict": "a dictionary", "bool": "a bool",
    "NoneType": "None",
}


def _type_name(t):
    return _TYPE_NAMES.get(t.__name__, "a " + t.__name__)


def _make_check_env(ns, out, code, figs):
    def need(name, kind=None):
        if name not in ns:
            raise Fail(f"I couldn't find a variable called `{name}`. Make sure you create it with exactly that name.")
        val = ns[name]
        if kind is not None and not isinstance(val, kind):
            kinds = kind if isinstance(kind, tuple) else (kind,)
            want = " or ".join(_type_name(k) for k in kinds)
            raise Fail(f"`{name}` should be {want}, but it's {_type_name(type(val))}.")
        return val

    def need_func(name):
        f = need(name)
        if not callable(f):
            raise Fail(f"`{name}` should be a function (made with def).")
        return f

    def expect(cond, msg):
        if not cond:
            raise Fail(msg)

    def close(a, b, tol=1e-6):
        try:
            return abs(float(a) - float(b)) <= tol * max(1.0, abs(float(b)))
        except (TypeError, ValueError):
            return False

    def uses(*node_names):
        """True if the learner's code contains any of the given AST node types."""
        try:
            tree = ast.parse(code)
        except SyntaxError:
            return False
        found = {type(n).__name__ for n in ast.walk(tree)}
        return any(n in found for n in node_names)

    def calls(name):
        """True if the code calls something ending in `name`, e.g. calls('mean')."""
        try:
            tree = ast.parse(code)
        except SyntaxError:
            return False
        for n in ast.walk(tree):
            if isinstance(n, ast.Call):
                f = n.func
                if (isinstance(f, ast.Name) and f.id == name) or (isinstance(f, ast.Attribute) and f.attr == name):
                    return True
        return False

    def call(fn, *args, fname=None):
        try:
            return fn(*args)
        except Fail:
            raise
        except Exception as e:
            label = fname or getattr(fn, "__name__", "your function")
            arg_s = ", ".join(repr(a) for a in args)
            raise Fail(f"{label}({arg_s}) raised {type(e).__name__}: {e}")

    def assigned_using(target, *names):
        """True if some assignment to `target` uses any of `names` on its right-hand side."""
        try:
            tree = ast.parse(code)
        except SyntaxError:
            return False
        for n in ast.walk(tree):
            if isinstance(n, (ast.Assign, ast.AugAssign, ast.AnnAssign)) and n.value is not None:
                targets = n.targets if isinstance(n, ast.Assign) else [n.target]
                if any(isinstance(t, ast.Name) and t.id == target for t in targets):
                    used = {x.id for x in ast.walk(n.value) if isinstance(x, ast.Name)}
                    if any(nm in used for nm in names):
                        return True
        return False

    def axes_of(fig_index=0):
        expect(len(figs) > fig_index, "I couldn't find a figure. Make sure your code draws a plot (e.g. plt.plot(...)).")
        return figs[fig_index].get_axes()

    env = {
        "ns": ns, "out": out, "code": code, "figs": figs, "Fail": Fail,
        "need": need, "need_func": need_func, "expect": expect, "close": close,
        "uses": uses, "calls": calls, "call": call, "axes_of": axes_of,
        "assigned_using": assigned_using,
    }
    return env


# ------------------------------------------------------------------ main API
def run(payload_json):
    p = json.loads(payload_json)
    code = p.get("code", "")
    check = p.get("check") or ""
    mode = p.get("mode", "run")
    result = {"stdout": "", "display": None, "images": [], "error": None, "hint": None,
              "passed": None, "message": None}

    plt = _prepare_matplotlib() if _wants_matplotlib(code, check) else None
    builtins.input = _no_input
    ns = {"__name__": "__main__"}
    buf = io.StringIO()
    value = None
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        with redirect_stdout(buf), redirect_stderr(buf):
            try:
                value = _execute(code, ns)
            except BaseException as exc:  # noqa - we want to report everything, incl. SystemExit
                result["error"], result["hint"] = _format_error(exc)
    out = buf.getvalue()
    if len(out) > 20000:
        out = out[:20000] + "\n... (output trimmed)"
    result["stdout"] = out
    if result["error"] is None:
        try:
            result["display"] = _display_value(value)
        except Exception:
            result["display"] = None

    figs = []
    if plt is None and "matplotlib.pyplot" in sys.modules:
        plt = sys.modules["matplotlib.pyplot"]
    if plt is not None:
        try:
            figs, result["images"] = _collect_figures(plt)
        except Exception as exc:
            result["error"] = result["error"] or f"Couldn't draw the figure: {type(exc).__name__}: {exc}"

    if mode == "check":
        if result["error"]:
            result["passed"] = False
            result["message"] = "Your code raised an error, so it couldn't be checked. Fix the error first."
        else:
            env = _make_check_env(ns, out, code, figs)
            try:
                with warnings.catch_warnings():
                    warnings.simplefilter("ignore")
                    with redirect_stdout(io.StringIO()):
                        exec(compile(check, "<checker>", "exec"), env)
                result["passed"] = True
                result["message"] = env.get("SUCCESS") or "All checks passed!"
            except Fail as f:
                result["passed"] = False
                result["message"] = str(f)
            except AssertionError as a:
                result["passed"] = False
                result["message"] = str(a) or "Not quite - one of the checks didn't pass."
            except Exception as e:
                result["passed"] = False
                result["message"] = f"Something in your answer didn't behave as expected ({type(e).__name__}: {e})."

    if plt is not None:
        plt.close("all")
    return json.dumps(result)
