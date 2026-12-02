/*
 * Getting to Grips with Python - course content.
 *
 * Each module has a lesson (HTML blocks and runnable examples) and tasks.
 * A task has: id, title, prompt (HTML), starter code, hint, solution and a
 * Python `check` snippet. The checker runs after the learner's code with:
 *   ns         - the learner's variables          out   - everything they printed
 *   code       - their source code                figs  - matplotlib figures
 *   need(name, type)  need_func(name)  expect(cond, msg)  close(a, b, tol)
 *   uses("For", "ListComp", ...)  calls("len")  call(fn, *args)  axes_of(i)
 *   assigned_using(target, *names)
 * Raise a failure with expect(False, "message"). Set SUCCESS = "..." for a
 * custom pass message.
 *
 * Note: content lives in String.raw template literals, so avoid backticks
 * and "${" inside them.
 */
window.GTGP_COURSE = {
  id: "gtgp",
  title: "Getting to Grips with Python",
  subtitle: "Scientific Python foundations: loading, inspecting and visualising data",
  author: "Dexter Shepherd",
  modules: [

  // ======================================================================
  {
    id: "m1",
    title: "First steps",
    blurb: "Printing, variables, arithmetic and the basic types of data.",
    lesson: [
      { html: String.raw`
<p>Welcome! Every task on this page runs real Python in your browser - nothing to install. Type in the code boxes, press <b>Run</b> to try things out, and <b>Check</b> when you think you've solved the task. You need to pass every task to unlock the next module and, eventually, your certificate.</p>
<p>Your progress is saved in a cookie on this device, so you can close the page and come back later.</p>
<h3>Printing and comments</h3>
<p><code>print()</code> shows a value. Anything after a <code>#</code> is a <em>comment</em> - Python ignores it, so use comments to explain your code to humans.</p>` },
      { example: String.raw`# This line is a comment
print("Data logging is fun")
print(3 + 4)` },
      { html: String.raw`
<h3>Variables</h3>
<p>A variable is a name that stores a value. Use <code>=</code> to assign. Names are case-sensitive and can't contain spaces, so we use <code>snake_case</code>.</p>
<p>Python does arithmetic with <code>+ - * /</code>. There's also <code>**</code> (power), <code>//</code> (whole-number division) and <code>%</code> (remainder).</p>` },
      { example: String.raw`voltage = 3.3
current = 0.02
power = voltage * current
print(power)

minutes = 135
print(minutes // 60, "hours and", minutes % 60, "minutes")` },
      { html: String.raw`
<h3>Types</h3>
<p>Every value has a type: <code>int</code> (whole numbers), <code>float</code> (decimals), <code>str</code> (text, in quotes) and <code>bool</code> (<code>True</code>/<code>False</code>). <code>type()</code> tells you which you have. <em>f-strings</em> let you drop values into text, and <code>:.2f</code> rounds to 2 decimal places.</p>` },
      { example: String.raw`name = "TacTip"
pins = 127
depth_mm = 2.456
print(type(name), type(pins), type(depth_mm))
print(f"{name} has {pins} pins and pressed {depth_mm:.1f} mm")` },
    ],
    tasks: [
      {
        id: "1.1", title: "Hello, world",
        prompt: String.raw`<p>The tradition for any first program: print the message <code>Hello, world!</code> exactly as written (capital H, comma, exclamation mark).</p>`,
        starter: String.raw`# Print the message here
`,
        hint: String.raw`Text needs to go inside quote marks: print("...")`,
        solution: String.raw`print("Hello, world!")`,
        check: String.raw`
lines = [l.strip() for l in out.strip().splitlines()]
expect(len(lines) > 0, "Nothing was printed. Use print(...) to show the message.")
expect("Hello, world!" in lines, "Close! Make sure you print exactly: Hello, world!  (capital H, a comma and an exclamation mark).")
SUCCESS = "Your first Python program. Everything else builds on this."
`
      },
      {
        id: "1.2", title: "Sensor maths",
        prompt: String.raw`<p>A temperature sensor reports <code>temp_c = 23.5</code> degrees Celsius.</p>
<ol><li>Create <code>temp_f</code>, the temperature in Fahrenheit, <b>calculated from</b> <code>temp_c</code> using F = C &times; 9/5 + 32.</li>
<li>The logger takes a reading every 15 minutes. Create <code>readings_per_day</code> as a whole number (an <code>int</code>) using <code>//</code>.</li></ol>`,
        starter: String.raw`temp_c = 23.5   # a reading from a temperature sensor

temp_f = 0           # replace 0 with your calculation
readings_per_day = 0 # minutes in a day // minutes between readings

print(temp_f)
print(readings_per_day)
`,
        hint: String.raw`temp_f = temp_c * 9 / 5 + 32. There are 24 * 60 minutes in a day.`,
        solution: String.raw`temp_c = 23.5

temp_f = temp_c * 9 / 5 + 32
readings_per_day = 24 * 60 // 15

print(temp_f)
print(readings_per_day)`,
        check: String.raw`
f = need("temp_f", (int, float))
expect(close(f, 74.3), f"temp_f should be 74.3, but it's {f}. Check the formula: C x 9/5 + 32.")
expect(assigned_using("temp_f", "temp_c"), "Calculate temp_f from the temp_c variable rather than typing the answer in - that way it works for any reading.")
r = need("readings_per_day")
expect(type(r) is int, f"readings_per_day should be an int (whole number) - you have a {type(r).__name__}. Use // rather than /.")
expect(r == 96, f"readings_per_day should be 96, but it's {r}.")
`
      },
      {
        id: "1.3", title: "Know your types",
        prompt: String.raw`<p>Describe a field logger with four variables, each a different type:</p>
<ul><li><code>site</code> - the text <code>"greenhouse"</code></li>
<li><code>n_sensors</code> - the whole number <code>3</code></li>
<li><code>battery_v</code> - the decimal <code>3.7</code></li>
<li><code>is_logging</code> - the boolean <code>True</code></li></ul>
<p>Then print the type of each one.</p>`,
        starter: String.raw`# Create the four variables here


# Print their types, e.g. print(type(site))
`,
        hint: String.raw`Text needs quotes ("greenhouse"); True has a capital T and no quotes.`,
        solution: String.raw`site = "greenhouse"
n_sensors = 3
battery_v = 3.7
is_logging = True

print(type(site), type(n_sensors), type(battery_v), type(is_logging))`,
        check: String.raw`
expect(need("site", str) == "greenhouse", "site should be the text 'greenhouse' (all lower case).")
n = need("n_sensors")
expect(type(n) is int and n == 3, "n_sensors should be the int 3 (no quotes, no decimal point).")
b = need("battery_v")
expect(type(b) is float and close(b, 3.7), "battery_v should be the float 3.7.")
L = need("is_logging")
expect(L is True, "is_logging should be the boolean True - capital T, and no quote marks.")
expect("class" in out, "Print the type of each variable with print(type(...)).")
`
      },
      {
        id: "1.4", title: "Tidy output with f-strings",
        prompt: String.raw`<p>Raw sensor values often have far too many decimal places. Using an <b>f-string</b>, create a variable <code>message</code> that reads exactly:</p>
<pre class="target">DHT22 reading: 21.46 C</pre>
<p>built from the <code>sensor</code> and <code>reading</code> variables, then print it.</p>`,
        starter: String.raw`sensor = "DHT22"
reading = 21.4567

message = ""   # build this with an f-string
print(message)
`,
        hint: String.raw`f"{sensor} reading: {reading:.2f} C" - the :.2f rounds to 2 decimal places.`,
        solution: String.raw`sensor = "DHT22"
reading = 21.4567

message = f"{sensor} reading: {reading:.2f} C"
print(message)`,
        check: String.raw`
m = need("message", str)
expect(uses("JoinedStr"), "Use an f-string - text with an f before the opening quote, like f\"...\".")
expect(m.strip() == "DHT22 reading: 21.46 C", f"message is {m!r} - it should be exactly 'DHT22 reading: 21.46 C'.")
expect("DHT22 reading: 21.46 C" in out, "Don't forget to print(message).")
`
      },
    ]
  },

  // ======================================================================
  {
    id: "m2",
    title: "Lists, loops and dictionaries",
    blurb: "Storing many readings, looping over them, and labelling data.",
    lesson: [
      { html: String.raw`
<h3>Lists</h3>
<p>A list holds many values in order - perfect for a series of sensor readings. Python counts positions (indexes) from <b>0</b>, and negative indexes count back from the end. <code>len()</code> gives the number of items.</p>` },
      { example: String.raw`readings = [18.2, 19.5, 21.1, 22.8]
print(readings[0])     # first
print(readings[-1])    # last
print(len(readings))   # how many
readings.append(23.0)  # add one to the end
print(readings)` },
      { html: String.raw`
<h3>Slicing</h3>
<p><code>list[start:stop]</code> takes a section, from <code>start</code> up to <em>but not including</em> <code>stop</code>. Leave either out to go from the beginning or to the end.</p>` },
      { example: String.raw`readings = [18.2, 19.5, 21.1, 22.8, 21.9, 20.4]
print(readings[1:4])   # positions 1, 2, 3
print(readings[:2])    # first two
print(readings[-2:])   # last two` },
      { html: String.raw`
<h3>For loops</h3>
<p>A <code>for</code> loop repeats the indented block once for each item. The indentation (4 spaces) is how Python knows what's inside the loop. <code>range(n)</code> gives the numbers 0 to n-1.</p>` },
      { example: String.raw`readings = [18.2, 19.5, 21.1]
for r in readings:
    print("reading:", r)

doubled = []
for i in range(5):
    doubled.append(i * 2)
print(doubled)

# a list comprehension does the same in one line
print([i * 2 for i in range(5)])` },
      { html: String.raw`
<h3>Dictionaries</h3>
<p>A dictionary stores <em>key: value</em> pairs, so you can look things up by name instead of position. Pandas tables, which you'll meet soon, work a lot like a dictionary of columns.</p>` },
      { example: String.raw`logger = {"id": "L7", "site": "field", "battery_v": 3.9}
print(logger["site"])
logger["battery_v"] = 3.8      # change a value
logger["firmware"] = "1.2"     # add a new key
print(logger)
print(list(logger.keys()))` },
    ],
    tasks: [
      {
        id: "2.1", title: "Indexing",
        prompt: String.raw`<p>From the list of readings, create:</p>
<ul><li><code>first</code> - the first reading</li><li><code>last</code> - the last reading (use a negative index)</li>
<li><code>middle</code> - the reading at index 3</li><li><code>n</code> - how many readings there are, using <code>len()</code></li></ul>`,
        starter: String.raw`readings = [18.2, 19.5, 21.1, 22.8, 21.9, 20.4, 19.0]

`,
        hint: String.raw`first = readings[0], last = readings[-1], n = len(readings)`,
        solution: String.raw`readings = [18.2, 19.5, 21.1, 22.8, 21.9, 20.4, 19.0]

first = readings[0]
last = readings[-1]
middle = readings[3]
n = len(readings)`,
        check: String.raw`
expect(close(need("first"), 18.2), "first should be the reading at index 0.")
expect(close(need("last"), 19.0), "last should be the final reading - try readings[-1].")
expect(close(need("middle"), 22.8), "middle should be readings[3] - remember counting starts at 0.")
expect(need("n") == 7, "n should be the number of readings.")
expect(calls("len"), "Use len(readings) to count, so it still works if the list changes.")
`
      },
      {
        id: "2.2", title: "Slicing and appending",
        prompt: String.raw`<p>A new reading of <code>18.5</code> has just arrived.</p>
<ol><li>Add it to the end of <code>readings</code> with <code>.append()</code>.</li>
<li>Create <code>morning</code> - the first three readings, using a slice.</li>
<li>Create <code>latest_three</code> - the last three readings (including the new one), using a slice.</li></ol>`,
        starter: String.raw`readings = [18.2, 19.5, 21.1, 22.8, 21.9, 20.4, 19.0]

`,
        hint: String.raw`readings.append(18.5), then readings[:3] and readings[-3:]`,
        solution: String.raw`readings = [18.2, 19.5, 21.1, 22.8, 21.9, 20.4, 19.0]

readings.append(18.5)
morning = readings[:3]
latest_three = readings[-3:]`,
        check: String.raw`
r = need("readings", list)
expect(len(r) == 8 and close(r[-1], 18.5), "readings should now end with 18.5 (8 readings in total). Use readings.append(18.5).")
expect(calls("append"), "Use the .append() method to add the reading.")
expect(need("morning", list) == [18.2, 19.5, 21.1], "morning should be the first three readings: readings[:3].")
expect(need("latest_three", list) == [20.4, 19.0, 18.5], "latest_three should be the last three readings, including 18.5. Make sure you append first, then slice with readings[-3:].")
`
      },
      {
        id: "2.3", title: "A running total",
        prompt: String.raw`<p>Without using <code>sum()</code>, use a <code>for</code> loop to add up all the readings into <code>total</code>. Then calculate their average as <code>mean_temp</code>.</p>
<p>(In practice you'd use <code>sum()</code> or NumPy - but loops are how those work underneath, and you'll need them for more complicated jobs.)</p>`,
        starter: String.raw`readings = [18.2, 19.5, 21.1, 22.8, 21.9, 20.4, 19.0]

total = 0
# loop over the readings, adding each one to total


mean_temp = 0  # replace with the average

print(total, mean_temp)
`,
        hint: String.raw`Inside the loop: total = total + r  (or total += r). Then mean_temp = total / len(readings).`,
        solution: String.raw`readings = [18.2, 19.5, 21.1, 22.8, 21.9, 20.4, 19.0]

total = 0
for r in readings:
    total += r

mean_temp = total / len(readings)

print(total, mean_temp)`,
        check: String.raw`
expect(uses("For"), "Use a for loop to add up the readings.")
expect(not calls("sum"), "Try it without sum() this time - use the loop to build up total.")
expect(close(need("total"), 142.9, 1e-9), "total should be the sum of all the readings (142.9). Is the line that adds to total indented inside the loop?")
expect(close(need("mean_temp"), 142.9 / 7, 1e-9), "mean_temp should be total divided by the number of readings.")
`
      },
      {
        id: "2.4", title: "Converting a whole list",
        prompt: String.raw`<p>Make a new list <code>readings_f</code> with every reading converted to Fahrenheit (F = C &times; 9/5 + 32). Use either a loop with <code>.append()</code> or a list comprehension.</p>`,
        starter: String.raw`readings_c = [18.2, 19.5, 21.1, 22.8, 21.9]

readings_f = []

print(readings_f)
`,
        hint: String.raw`readings_f = [c * 9 / 5 + 32 for c in readings_c]`,
        solution: String.raw`readings_c = [18.2, 19.5, 21.1, 22.8, 21.9]

readings_f = [c * 9 / 5 + 32 for c in readings_c]

print(readings_f)`,
        check: String.raw`
f = need("readings_f", list)
src = [18.2, 19.5, 21.1, 22.8, 21.9]
expect(len(f) == 5, f"readings_f should have 5 values, it has {len(f)}.")
expect(all(close(a, c * 9 / 5 + 32) for a, c in zip(f, src)), "Some converted values aren't right - check the formula is applied to each reading.")
expect(uses("For", "ListComp"), "Use a loop or a list comprehension rather than typing the numbers in.")
`
      },
      {
        id: "2.5", title: "Dictionaries",
        prompt: String.raw`<p>Using the <code>station</code> dictionary:</p>
<ol><li>Create <code>site_name</code> by looking up the <code>"site"</code> key.</li>
<li>Add a new key <code>"humidity"</code> with the value <code>88</code>.</li>
<li>The temperature was mis-read: change <code>"temp"</code> to <code>14.6</code>.</li></ol>`,
        starter: String.raw`station = {"id": "S1", "site": "forest", "temp": 14.2}

`,
        hint: String.raw`site_name = station["site"]; station["humidity"] = 88`,
        solution: String.raw`station = {"id": "S1", "site": "forest", "temp": 14.2}

site_name = station["site"]
station["humidity"] = 88
station["temp"] = 14.6
print(station)`,
        check: String.raw`
s = need("station", dict)
expect(need("site_name") == "forest", "site_name should come from station[\"site\"].")
expect(assigned_using("site_name", "station"), "Look the value up from the dictionary rather than typing it.")
expect(s.get("humidity") == 88, "station should have a key \"humidity\" with the value 88.")
expect(close(s.get("temp", 0), 14.6), "Change station[\"temp\"] to 14.6.")
expect(s.get("id") == "S1" and s.get("site") == "forest", "Keep the existing id and site keys.")
`
      },
    ]
  },

  // ======================================================================
  {
    id: "m3",
    title: "Decisions and functions",
    blurb: "if/elif/else, and packaging code into reusable functions.",
    lesson: [
      { html: String.raw`
<h3>Making decisions</h3>
<p>Comparisons (<code>&gt; &lt; &gt;= &lt;= == !=</code>) give <code>True</code> or <code>False</code>. An <code>if</code> block only runs when its condition is true; <code>elif</code> and <code>else</code> handle the other cases. Combine conditions with <code>and</code> / <code>or</code>. Note <code>==</code> compares, <code>=</code> assigns.</p>` },
      { example: String.raw`humidity = 92

if humidity > 90:
    print("Very humid - check the enclosure seal")
elif humidity > 60:
    print("Humid")
else:
    print("Dry")

print(humidity > 50 and humidity < 95)` },
      { html: String.raw`
<h3>Functions</h3>
<p>A function packages up code so you can reuse it. <code>def</code> names it and lists its inputs (<em>parameters</em>); <code>return</code> sends a result back. Returning (not printing) is what lets you use the result in further calculations.</p>` },
      { example: String.raw`def volts_from_adc(raw, vref=3.3, bits=16):
    """Convert a raw ADC reading to volts."""
    return raw / (2 ** bits - 1) * vref

v = volts_from_adc(32768)
print(round(v, 3))
print(volts_from_adc(65535))` },
    ],
    tasks: [
      {
        id: "3.1", title: "Counting with if",
        prompt: String.raw`<p>Loop over <code>readings</code> and use an <code>if</code> to:</p>
<ul><li>count how many are <b>above</b> 20 into <code>n_warm</code></li>
<li>collect those readings in a list called <code>warm_readings</code></li></ul>`,
        starter: String.raw`readings = [18.2, 19.5, 21.1, 22.8, 21.9, 20.4, 19.0, 20.0]

n_warm = 0
warm_readings = []

print(n_warm, warm_readings)
`,
        hint: String.raw`for r in readings:  then inside it  if r > 20:  then (indented again) n_warm += 1 and warm_readings.append(r)`,
        solution: String.raw`readings = [18.2, 19.5, 21.1, 22.8, 21.9, 20.4, 19.0, 20.0]

n_warm = 0
warm_readings = []
for r in readings:
    if r > 20:
        n_warm += 1
        warm_readings.append(r)

print(n_warm, warm_readings)`,
        check: String.raw`
expect(uses("If") or uses("ListComp"), "Use an if statement inside your loop.")
w = need("warm_readings", list)
expect(w == [21.1, 22.8, 21.9, 20.4], f"warm_readings should be [21.1, 22.8, 21.9, 20.4] but is {w}. Note 20.0 is not *above* 20 - use > rather than >=.")
expect(need("n_warm") == 4, "n_warm should be 4.")
`
      },
      {
        id: "3.2", title: "Your first function",
        prompt: String.raw`<p>Write a function <code>c_to_f(c)</code> that takes a temperature in Celsius and <b>returns</b> it in Fahrenheit.</p>`,
        starter: String.raw`def c_to_f(c):
    # your code here
    pass


print(c_to_f(100))   # should be 212.0
`,
        hint: String.raw`Replace pass with:  return c * 9 / 5 + 32`,
        solution: String.raw`def c_to_f(c):
    return c * 9 / 5 + 32


print(c_to_f(100))`,
        check: String.raw`
f = need_func("c_to_f")
r = call(f, 0)
expect(r is not None, "c_to_f returned None - make sure you use return, not print.")
for c, want in [(0, 32), (100, 212), (-40, -40), (23.5, 74.3), (37, 98.6)]:
    got = call(f, c)
    expect(close(got, want), f"c_to_f({c}) should be {want}, but gave {got}.")
`
      },
      {
        id: "3.3", title: "Classifying readings",
        prompt: String.raw`<p>Write <code>classify(temp)</code> that returns:</p>
<ul><li><code>"cold"</code> if temp is below 10</li><li><code>"mild"</code> if temp is from 10 to 25 (inclusive)</li><li><code>"hot"</code> if temp is above 25</li></ul>
<p>Turning numbers into categories like this is exactly how labels for classification datasets are often made.</p>`,
        starter: String.raw`def classify(temp):
    pass


for t in [5, 10, 18, 25, 31]:
    print(t, classify(t))
`,
        hint: String.raw`if temp < 10: return "cold"  /  elif temp <= 25: return "mild"  /  else: return "hot"`,
        solution: String.raw`def classify(temp):
    if temp < 10:
        return "cold"
    elif temp <= 25:
        return "mild"
    else:
        return "hot"


for t in [5, 10, 18, 25, 31]:
    print(t, classify(t))`,
        check: String.raw`
f = need_func("classify")
cases = [(-5, "cold"), (5, "cold"), (9.99, "cold"), (10, "mild"), (17, "mild"), (25, "mild"), (25.1, "hot"), (40, "hot")]
for t, want in cases:
    got = call(f, t)
    expect(got == want, f"classify({t}) should return {want!r} but returned {got!r}. Check your boundaries - 10 and 25 both count as mild.")
`
      },
      {
        id: "3.4", title: "FizzBuzz",
        prompt: String.raw`<p>A classic from the original course's day-one lab. Write <code>fizzbuzz(n)</code> that returns a <b>list</b> counting from 1 to n, but:</p>
<ul><li>numbers divisible by 3 become <code>"Fizz"</code></li><li>numbers divisible by 5 become <code>"Buzz"</code></li><li>numbers divisible by both become <code>"FizzBuzz"</code></li></ul>
<p>So <code>fizzbuzz(5)</code> returns <code>[1, 2, "Fizz", 4, "Buzz"]</code>.</p>`,
        starter: String.raw`def fizzbuzz(n):
    results = []
    # your code here
    return results


print(fizzbuzz(15))
`,
        hint: String.raw`Use % for remainders: x % 3 == 0 means divisible by 3. Check the "both" case first! Loop with range(1, n + 1).`,
        solution: String.raw`def fizzbuzz(n):
    results = []
    for x in range(1, n + 1):
        if x % 15 == 0:
            results.append("FizzBuzz")
        elif x % 3 == 0:
            results.append("Fizz")
        elif x % 5 == 0:
            results.append("Buzz")
        else:
            results.append(x)
    return results


print(fizzbuzz(15))`,
        check: String.raw`
f = need_func("fizzbuzz")
def ref(n):
    return ["FizzBuzz" if x % 15 == 0 else "Fizz" if x % 3 == 0 else "Buzz" if x % 5 == 0 else str(x) for x in range(1, n + 1)]
for n in (5, 15, 50):
    got = call(f, n)
    expect(isinstance(got, list), f"fizzbuzz({n}) should return a list, but returned {type(got).__name__}.")
    expect(len(got) == n, f"fizzbuzz({n}) should have {n} items (1 to {n}), but has {len(got)}. Try range(1, n + 1).")
    norm = [str(v) for v in got]
    bad = [i + 1 for i, (a, b) in enumerate(zip(norm, ref(n))) if a != b]
    if bad:
        i = bad[0]
        expect(False, f"fizzbuzz({n}) is wrong at number {i}: expected {ref(n)[i - 1]!r}, got {got[i - 1]!r}. Check the FizzBuzz (divisible by both) case comes first.")
`
      },
      {
        id: "3.5", title: "Summarising data",
        prompt: String.raw`<p>Write <code>summarise(values)</code> that returns a <b>dictionary</b> with keys <code>"min"</code>, <code>"max"</code> and <code>"mean"</code> for a list of numbers. You can use <code>min()</code>, <code>max()</code>, <code>sum()</code> and <code>len()</code>.</p>
<p>This is a tiny version of pandas' <code>describe()</code>, which you'll use in module 5.</p>`,
        starter: String.raw`def summarise(values):
    pass


print(summarise([18.2, 19.5, 21.1, 22.8]))
`,
        hint: String.raw`return {"min": min(values), "max": max(values), "mean": sum(values) / len(values)}`,
        solution: String.raw`def summarise(values):
    return {
        "min": min(values),
        "max": max(values),
        "mean": sum(values) / len(values),
    }


print(summarise([18.2, 19.5, 21.1, 22.8]))`,
        check: String.raw`
f = need_func("summarise")
for vals in ([18.2, 19.5, 21.1, 22.8], [5, -3, 12, 0, 7], [42]):
    got = call(f, vals)
    expect(isinstance(got, dict), f"summarise should return a dictionary, but returned {type(got).__name__}.")
    for k in ("min", "max", "mean"):
        expect(k in got, f"The dictionary is missing the key {k!r}.")
    expect(close(got["min"], min(vals)) and close(got["max"], max(vals)), f"min/max are wrong for {vals}.")
    expect(close(got["mean"], sum(vals) / len(vals)), f"mean is wrong for {vals}: got {got['mean']}.")
`
      },
    ]
  },

  // ======================================================================
  {
    id: "m4",
    title: "NumPy: fast numbers",
    blurb: "Arrays, vectorised maths, statistics and filtering.",
    lesson: [
      { html: String.raw`
<h3>Why NumPy?</h3>
<p>Lists are flexible but slow for maths. NumPy <em>arrays</em> hold numbers of one type and let you do maths on the whole array at once (<em>vectorised</em>) - no loop needed. Almost every scientific and machine learning library in Python is built on NumPy.</p>` },
      { example: String.raw`import numpy as np

arr = np.array([18.2, 19.5, 21.1, 22.8])
print(arr * 2)         # every element doubled
print(arr - arr.mean())
print(arr.min(), arr.max(), arr.mean(), arr.std())
print(np.argmax(arr))  # index of the largest value` },
      { html: String.raw`
<h3>Boolean masks</h3>
<p>Comparing an array gives an array of <code>True</code>/<code>False</code>. Use that <em>mask</em> inside square brackets to keep only the matching values - the standard way to filter out bad sensor readings.</p>` },
      { example: String.raw`import numpy as np

arr = np.array([3.1, 3.3, 0.0, 3.2, 0.0, 3.4])
mask = arr > 0
print(mask)
print(arr[mask])
print(mask.sum(), "good readings")` },
      { html: String.raw`
<h3>2D arrays</h3>
<p>Data often comes as a table: rows and columns. <code>.shape</code> gives (rows, columns). <code>axis=0</code> works down the columns, <code>axis=1</code> across the rows. <code>data[:, 0]</code> means "every row, column 0".</p>` },
      { example: String.raw`import numpy as np

data = np.array([[1, 2, 3],
                 [4, 5, 6]])
print(data.shape)
print(data.mean(axis=0))   # mean of each column
print(data.mean(axis=1))   # mean of each row
print(data[:, 0])          # first column
print(np.linspace(0, 1, 5))` },
    ],
    tasks: [
      {
        id: "4.1", title: "Arrays",
        prompt: String.raw`<p>Import NumPy as <code>np</code>. Turn <code>readings</code> into an array called <code>arr</code>, then make <code>arr_f</code> - all of them in Fahrenheit - <b>without a loop</b>.</p>`,
        starter: String.raw`readings = [18.2, 19.5, 21.1, 22.8, 21.9, 20.4, 19.0]

`,
        hint: String.raw`import numpy as np, then arr = np.array(readings) and arr_f = arr * 9 / 5 + 32`,
        solution: String.raw`import numpy as np

readings = [18.2, 19.5, 21.1, 22.8, 21.9, 20.4, 19.0]

arr = np.array(readings)
arr_f = arr * 9 / 5 + 32
print(arr_f)`,
        check: String.raw`
import numpy as np
a = need("arr", np.ndarray)
af = need("arr_f", np.ndarray)
expect(a.shape == (7,), "arr should contain the 7 readings.")
expect(np.allclose(af, a * 9 / 5 + 32), "arr_f values aren't right - apply the formula to the whole array.")
expect(not uses("For", "ListComp"), "Do this one without a loop - NumPy can do maths on the whole array at once.")
`
      },
      {
        id: "4.2", title: "Quick statistics",
        prompt: String.raw`<p>Using NumPy functions or array methods, create:</p>
<ul><li><code>mean_t</code> - the mean</li><li><code>std_t</code> - the standard deviation</li><li><code>max_t</code> - the maximum</li><li><code>i_max</code> - the <em>index</em> of the maximum (use <code>np.argmax</code>)</li></ul>`,
        starter: String.raw`import numpy as np

arr = np.array([18.2, 19.5, 21.1, 22.8, 21.9, 20.4, 19.0])

`,
        hint: String.raw`arr.mean(), arr.std(), arr.max() and np.argmax(arr)`,
        solution: String.raw`import numpy as np

arr = np.array([18.2, 19.5, 21.1, 22.8, 21.9, 20.4, 19.0])

mean_t = arr.mean()
std_t = arr.std()
max_t = arr.max()
i_max = np.argmax(arr)
print(mean_t, std_t, max_t, i_max)`,
        check: String.raw`
import numpy as np
a = np.array([18.2, 19.5, 21.1, 22.8, 21.9, 20.4, 19.0])
expect(close(need("mean_t"), a.mean()), "mean_t isn't the mean of arr.")
s = need("std_t")
expect(close(s, a.std()) or close(s, a.std(ddof=1)), "std_t isn't the standard deviation of arr.")
expect(close(need("max_t"), 22.8), "max_t should be the largest reading.")
expect(int(need("i_max")) == 3, "i_max should be the index (position) of the largest value - np.argmax gives this.")
`
      },
      {
        id: "4.3", title: "Cleaning with masks",
        prompt: String.raw`<p>This logger writes <code>-999</code> when its sensor fails to respond - a common convention. Using boolean masks:</p>
<ul><li><code>valid</code> - an array of only the real readings</li><li><code>n_errors</code> - how many readings were -999</li><li><code>mean_valid</code> - the mean of the valid readings</li></ul>
<p>Notice how wrong the mean would be if you forgot to clean the data!</p>`,
        starter: String.raw`import numpy as np

arr = np.array([18.2, 19.5, -999, 22.8, 21.9, -999, 19.0, 20.6])
print("Naive mean:", arr.mean())

`,
        hint: String.raw`valid = arr[arr != -999]; n_errors = (arr == -999).sum()`,
        solution: String.raw`import numpy as np

arr = np.array([18.2, 19.5, -999, 22.8, 21.9, -999, 19.0, 20.6])
print("Naive mean:", arr.mean())

valid = arr[arr != -999]
n_errors = (arr == -999).sum()
mean_valid = valid.mean()
print(n_errors, mean_valid)`,
        check: String.raw`
import numpy as np
v = need("valid", np.ndarray)
good = np.array([18.2, 19.5, 22.8, 21.9, 19.0, 20.6])
expect(v.shape == good.shape and np.allclose(v, good), "valid should contain only the 6 real readings, in their original order.")
expect(int(need("n_errors")) == 2, "n_errors should be 2.")
expect(close(need("mean_valid"), good.mean()), "mean_valid should be the mean of the valid readings only.")
`
      },
      {
        id: "4.4", title: "2D arrays",
        prompt: String.raw`<p><code>data</code> holds readings from 3 sensors (rows) at 5 times (columns). Create:</p>
<ul><li><code>shape</code> - the array's shape</li><li><code>sensor_means</code> - the mean of each sensor (each row)</li>
<li><code>time_means</code> - the mean at each time (each column)</li><li><code>first_time</code> - all three sensors' readings at the first time (column 0)</li></ul>`,
        starter: String.raw`import numpy as np

data = np.array([
    [21.0, 21.4, 22.1, 22.9, 23.0],   # sensor A
    [17.2, 17.9, 18.8, 19.5, 19.9],   # sensor B
    [14.1, 14.0, 14.6, 15.2, 15.0],   # sensor C
])

`,
        hint: String.raw`data.shape; data.mean(axis=1) for rows; data.mean(axis=0) for columns; data[:, 0]`,
        solution: String.raw`import numpy as np

data = np.array([
    [21.0, 21.4, 22.1, 22.9, 23.0],
    [17.2, 17.9, 18.8, 19.5, 19.9],
    [14.1, 14.0, 14.6, 15.2, 15.0],
])

shape = data.shape
sensor_means = data.mean(axis=1)
time_means = data.mean(axis=0)
first_time = data[:, 0]`,
        check: String.raw`
import numpy as np
d = np.array([[21.0, 21.4, 22.1, 22.9, 23.0],[17.2, 17.9, 18.8, 19.5, 19.9],[14.1, 14.0, 14.6, 15.2, 15.0]])
expect(tuple(need("shape")) == (3, 5), "shape should be (3, 5) - use data.shape.")
sm = np.asarray(need("sensor_means"))
expect(sm.shape == (3,) and np.allclose(sm, d.mean(axis=1)), "sensor_means should have one value per sensor (row) - try axis=1.")
tm = np.asarray(need("time_means"))
expect(tm.shape == (5,) and np.allclose(tm, d.mean(axis=0)), "time_means should have one value per time (column) - try axis=0.")
ft = np.asarray(need("first_time"))
expect(ft.shape == (3,) and np.allclose(ft, d[:, 0]), "first_time should be column 0: data[:, 0].")
`
      },
      {
        id: "4.5", title: "Generating data",
        prompt: String.raw`<p>Simulate a day of temperatures. Create:</p>
<ul><li><code>t</code> - 97 evenly spaced times from 0 to 24 hours (one every 15 minutes) using <code>np.linspace</code></li>
<li><code>temp</code> - the temperature at each time: <code>18 + 5 * np.sin((t - 9) / 24 * 2 * np.pi)</code></li></ul>
<p>You'll plot this in module 6.</p>`,
        starter: String.raw`import numpy as np

`,
        hint: String.raw`t = np.linspace(0, 24, 97)`,
        solution: String.raw`import numpy as np

t = np.linspace(0, 24, 97)
temp = 18 + 5 * np.sin((t - 9) / 24 * 2 * np.pi)
print(t[:5])
print(temp.max())`,
        check: String.raw`
import numpy as np
t = need("t", np.ndarray)
expect(t.shape == (97,), f"t should have 97 values, it has {t.size}.")
expect(close(t[0], 0) and close(t[-1], 24) and close(t[1], 0.25), "t should go from 0 to 24 in steps of 0.25 - np.linspace(0, 24, 97).")
temp = need("temp", np.ndarray)
expect(np.allclose(temp, 18 + 5 * np.sin((t - 9) / 24 * 2 * np.pi)), "temp doesn't match the formula.")
`
      },
    ]
  },

  // ======================================================================
  {
    id: "m5",
    title: "Pandas: loading and inspecting data",
    blurb: "Reading CSV files, exploring tables, cleaning and grouping.",
    lesson: [
      { html: String.raw`
<h3>DataFrames</h3>
<p>Pandas gives you the <em>DataFrame</em>: a table with named columns, like a spreadsheet you control with code. Loading a dataset is one line. Three files are available in this course:</p>
<ul><li><code>plant_growth_data.csv</code> - water given vs plant growth</li>
<li><code>plant_growth_sunlight_data.csv</code> - the same, with sunlight hours</li>
<li><code>datalog.csv</code> - 4 days of hourly readings from environmental loggers at three sites, with some gaps where sensors dropped out</li></ul>
<p>The first thing to do with any new dataset is <b>look at it</b>. If the last line of a code box is an expression (like <code>df.head()</code>), its value is shown automatically, like in a Jupyter notebook.</p>` },
      { example: String.raw`import pandas as pd

df = pd.read_csv("plant_growth_sunlight_data.csv")
print(df.shape)          # (rows, columns)
print(df.columns)
print(df.dtypes)
df.head()` },
      { html: String.raw`
<h3>Selecting and filtering</h3>
<p><code>df["column"]</code> gives one column (a <em>Series</em>); <code>df[["a", "b"]]</code> gives several. Put a condition in the square brackets to keep matching rows. <code>.iloc[]</code> selects by position.</p>` },
      { example: String.raw`import pandas as pd

df = pd.read_csv("plant_growth_sunlight_data.csv")
sunny = df[df["Sunlight (hours/day)"] > 9]
print(len(sunny), "sunny plants")
print(sunny["Plant Growth (cm)"].mean())
df.describe()` },
      { html: String.raw`
<h3>Missing data and grouping</h3>
<p>Real logs have gaps. <code>isna()</code> marks missing values (NaN), <code>dropna()</code> removes rows that have any. <code>groupby()</code> splits the table by a column and summarises each group.</p>` },
      { example: String.raw`import pandas as pd

log = pd.read_csv("datalog.csv")
print(log.isna().sum())
print(log["site"].unique())
log.groupby("site")["humidity_pct"].max()` },
    ],
    tasks: [
      {
        id: "5.1", title: "Load a CSV",
        prompt: String.raw`<p>Import pandas as <code>pd</code> and load <code>plant_growth_data.csv</code> into a DataFrame called <code>df</code>. Show the first rows with <code>df.head()</code>.</p>`,
        starter: String.raw``,
        hint: String.raw`import pandas as pd, then df = pd.read_csv("plant_growth_data.csv")`,
        solution: String.raw`import pandas as pd

df = pd.read_csv("plant_growth_data.csv")
df.head()`,
        check: String.raw`
import pandas as pd
df = need("df", pd.DataFrame)
expect(df.shape == (50, 2) and "Water (ml/day)" in df.columns, "df should be the plant_growth_data.csv file (50 rows, 2 columns).")
expect(calls("head"), "Have a look at the data with df.head().")
`
      },
      {
        id: "5.2", title: "Size and shape",
        prompt: String.raw`<p>Find out what you're working with:</p>
<ul><li><code>n_rows</code> and <code>n_cols</code> - from <code>df.shape</code></li><li><code>columns</code> - the column names as a list</li></ul>`,
        starter: String.raw`import pandas as pd

df = pd.read_csv("plant_growth_data.csv")

`,
        hint: String.raw`n_rows, n_cols = df.shape  (this "unpacks" the pair). columns = list(df.columns)`,
        solution: String.raw`import pandas as pd

df = pd.read_csv("plant_growth_data.csv")

n_rows, n_cols = df.shape
columns = list(df.columns)
print(n_rows, n_cols, columns)`,
        check: String.raw`
expect(need("n_rows") == 50, "n_rows should be the number of rows.")
expect(need("n_cols") == 2, "n_cols should be the number of columns.")
c = need("columns")
expect(list(c) == ["Water (ml/day)", "Plant Growth (cm)"], "columns should list the two column names.")
expect(isinstance(c, list), "Convert the columns to a list with list(df.columns).")
`
      },
      {
        id: "5.3", title: "Summary statistics",
        prompt: String.raw`<p>Create:</p>
<ul><li><code>stats</code> - the result of <code>df.describe()</code></li><li><code>mean_growth</code> - the mean of the <code>"Plant Growth (cm)"</code> column</li>
<li><code>max_water</code> - the maximum of the <code>"Water (ml/day)"</code> column</li></ul>
<p>Column names must match exactly - including spaces and brackets.</p>`,
        starter: String.raw`import pandas as pd

df = pd.read_csv("plant_growth_data.csv")

`,
        hint: String.raw`df["Plant Growth (cm)"].mean() and df["Water (ml/day)"].max()`,
        solution: String.raw`import pandas as pd

df = pd.read_csv("plant_growth_data.csv")

stats = df.describe()
mean_growth = df["Plant Growth (cm)"].mean()
max_water = df["Water (ml/day)"].max()
stats`,
        check: String.raw`
import pandas as pd
df = pd.read_csv("plant_growth_data.csv")
s = need("stats", pd.DataFrame)
expect("mean" in s.index and "std" in s.index, "stats should be the output of df.describe().")
expect(close(need("mean_growth"), df["Plant Growth (cm)"].mean()), "mean_growth isn't the mean of the growth column.")
expect(close(need("max_water"), 500), "max_water should be the largest value in the water column.")
`
      },
      {
        id: "5.4", title: "Selecting and filtering",
        prompt: String.raw`<p>Create:</p>
<ul><li><code>growth</code> - just the <code>"Plant Growth (cm)"</code> column</li>
<li><code>well_watered</code> - only the rows where water is <b>more than 300</b> ml/day</li>
<li><code>n_well_watered</code> - how many such rows there are</li>
<li><code>mean_well_watered</code> - the mean growth of those plants</li></ul>`,
        starter: String.raw`import pandas as pd

df = pd.read_csv("plant_growth_data.csv")

`,
        hint: String.raw`well_watered = df[df["Water (ml/day)"] > 300], then len(well_watered) and well_watered["Plant Growth (cm)"].mean()`,
        solution: String.raw`import pandas as pd

df = pd.read_csv("plant_growth_data.csv")

growth = df["Plant Growth (cm)"]
well_watered = df[df["Water (ml/day)"] > 300]
n_well_watered = len(well_watered)
mean_well_watered = well_watered["Plant Growth (cm)"].mean()
print(n_well_watered, mean_well_watered)`,
        check: String.raw`
import pandas as pd
df = pd.read_csv("plant_growth_data.csv")
g = need("growth", pd.Series)
expect(g.name == "Plant Growth (cm)" and len(g) == 50, "growth should be the whole \"Plant Growth (cm)\" column.")
ww = need("well_watered", pd.DataFrame)
ref = df[df["Water (ml/day)"] > 300]
expect(len(ww) == len(ref) and (ww["Water (ml/day)"] > 300).all(), f"well_watered should contain the {len(ref)} rows with more than 300 ml/day.")
expect(need("n_well_watered") == len(ref), f"n_well_watered should be {len(ref)}.")
expect(close(need("mean_well_watered"), ref["Plant Growth (cm)"].mean()), "mean_well_watered should be the mean growth of the well-watered plants only.")
`
      },
      {
        id: "5.5", title: "Missing data",
        prompt: String.raw`<p>Load <code>datalog.csv</code> into <code>log</code>. Some sensors dropped out, leaving gaps. Create:</p>
<ul><li><code>missing_per_column</code> - the number of missing values in each column</li><li><code>n_missing</code> - the total number of missing values</li>
<li><code>clean</code> - <code>log</code> with every incomplete row removed</li></ul>`,
        starter: String.raw`import pandas as pd

`,
        hint: String.raw`log.isna().sum() counts per column; add .sum() again for the total. clean = log.dropna()`,
        solution: String.raw`import pandas as pd

log = pd.read_csv("datalog.csv")
missing_per_column = log.isna().sum()
n_missing = missing_per_column.sum()
clean = log.dropna()
print(missing_per_column)
print(n_missing, log.shape, clean.shape)`,
        check: String.raw`
import pandas as pd
log = need("log", pd.DataFrame)
expect(log.shape == (288, 5), "log should be the full datalog.csv file (288 rows).")
m = need("missing_per_column")
expect(hasattr(m, "to_dict") and m.to_dict().get("temperature_c") == 6, "missing_per_column should be log.isna().sum() - one count per column.")
nm = need("n_missing")
expect(not hasattr(nm, "__len__"), "n_missing should be a single number - add a second .sum() to total the per-column counts.")
expect(int(nm) == 14, "n_missing should be the total number of missing values across the whole table.")
c = need("clean", pd.DataFrame)
expect(c.shape == (274, 5) and not c.isna().any().any(), "clean should have no missing values (274 complete rows) - use dropna().")
`
      },
      {
        id: "5.6", title: "Grouping",
        prompt: String.raw`<p>Using the cleaned log, create:</p>
<ul><li><code>site_means</code> - the mean <code>temperature_c</code> for each site, using <code>groupby</code></li>
<li><code>warmest_site</code> - the name of the warmest site (try <code>.idxmax()</code>)</li></ul>`,
        starter: String.raw`import pandas as pd

clean = pd.read_csv("datalog.csv").dropna()

`,
        hint: String.raw`clean.groupby("site")["temperature_c"].mean()`,
        solution: String.raw`import pandas as pd

clean = pd.read_csv("datalog.csv").dropna()

site_means = clean.groupby("site")["temperature_c"].mean()
warmest_site = site_means.idxmax()
print(site_means)
print("Warmest:", warmest_site)`,
        check: String.raw`
import pandas as pd
c = pd.read_csv("datalog.csv").dropna()
ref = c.groupby("site")["temperature_c"].mean()
sm = need("site_means", pd.Series)
expect(set(sm.index) == set(ref.index), "site_means should have one value per site.")
expect(all(close(sm[k], ref[k]) for k in ref.index), "The values in site_means don't match the mean temperature for each site (of the cleaned data).")
expect(need("warmest_site") == "greenhouse", "warmest_site should be the site name with the highest mean.")
`
      },
      {
        id: "5.7", title: "Ready for machine learning",
        prompt: String.raw`<p>Machine learning libraries such as scikit-learn want a <b>feature matrix</b> <code>X</code> (one row per sample, one column per measurement) and a <b>label</b> array <code>y</code>. Create:</p>
<ul><li><code>X</code> - a NumPy array of the <code>temperature_c</code>, <code>humidity_pct</code> and <code>light_lux</code> columns of <code>clean</code></li>
<li><code>y</code> - a NumPy array of the <code>site</code> column</li></ul>
<p>Could a model predict which site a reading came from? That's the kind of question the machine learning course picks up next.</p>`,
        starter: String.raw`import pandas as pd

clean = pd.read_csv("datalog.csv").dropna()

`,
        hint: String.raw`X = clean[["temperature_c", "humidity_pct", "light_lux"]].to_numpy() - note the double square brackets for several columns.`,
        solution: String.raw`import pandas as pd

clean = pd.read_csv("datalog.csv").dropna()

X = clean[["temperature_c", "humidity_pct", "light_lux"]].to_numpy()
y = clean["site"].to_numpy()
print(X.shape, y.shape)
print(X[:3], y[:3])`,
        check: String.raw`
import numpy as np, pandas as pd
c = pd.read_csv("datalog.csv").dropna()
X = need("X", np.ndarray)
y = need("y", np.ndarray)
expect(X.shape == (274, 3), f"X should have shape (274, 3) - one row per complete reading, 3 feature columns. Yours is {X.shape}.")
expect(np.allclose(X.astype(float), c[["temperature_c", "humidity_pct", "light_lux"]].to_numpy()), "X's columns should be temperature_c, humidity_pct and light_lux, in that order.")
expect(y.shape == (274,) and list(y[:3]) == list(c["site"].to_numpy()[:3]), "y should be the site column as an array.")
`
      },
    ]
  },

  // ======================================================================
  {
    id: "m6",
    title: "Visualising data with Matplotlib",
    blurb: "Line, scatter, histogram and bar plots, labels, legends and subplots.",
    lesson: [
      { html: String.raw`
<h3>Picking the right plot</h3>
<ul><li><b>Line</b> - something changing over time</li><li><b>Scatter</b> - the relationship between two measurements</li>
<li><b>Histogram</b> - how one measurement is distributed</li><li><b>Bar</b> - comparing a value across groups</li></ul>
<p>Every plot needs axis labels (with units!) and a title - a graph nobody can read isn't much use. Figures appear below the code box when you press Run.</p>` },
      { example: String.raw`import numpy as np
import matplotlib.pyplot as plt

x = np.linspace(0, 10, 50)
plt.plot(x, np.sin(x), label="sin")
plt.plot(x, np.cos(x), label="cos", linestyle="--")
plt.xlabel("Time (s)")
plt.ylabel("Signal (V)")
plt.title("Two signals")
plt.legend()
plt.show()` },
      { html: String.raw`
<h3>Figures with several panels</h3>
<p><code>plt.subplots()</code> returns a figure and an array of <em>axes</em> (panels). With axes you call methods directly, and labels are set with <code>set_xlabel</code>, <code>set_title</code> and so on.</p>` },
      { example: String.raw`import pandas as pd
import matplotlib.pyplot as plt

df = pd.read_csv("plant_growth_sunlight_data.csv")
fig, axes = plt.subplots(1, 2, figsize=(9, 3.5))
axes[0].scatter(df["Sunlight (hours/day)"], df["Plant Growth (cm)"], color="darkred")
axes[0].set_xlabel("Sunlight (hours/day)")
axes[0].set_ylabel("Growth (cm)")
axes[1].hist(df["Plant Growth (cm)"], bins=10, color="grey")
axes[1].set_xlabel("Growth (cm)")
axes[1].set_title("Distribution of growth")
plt.tight_layout()
plt.show()` },
    ],
    tasks: [
      {
        id: "6.1", title: "A line plot",
        prompt: String.raw`<p>Plot the simulated day of temperatures from task 4.5 as a line: <code>t</code> on the x-axis, <code>temp</code> on the y-axis.</p>`,
        starter: String.raw`import numpy as np
import matplotlib.pyplot as plt

t = np.linspace(0, 24, 97)
temp = 18 + 5 * np.sin((t - 9) / 24 * 2 * np.pi)

# plot here

plt.show()
`,
        hint: String.raw`plt.plot(t, temp)`,
        solution: String.raw`import numpy as np
import matplotlib.pyplot as plt

t = np.linspace(0, 24, 97)
temp = 18 + 5 * np.sin((t - 9) / 24 * 2 * np.pi)

plt.plot(t, temp)
plt.show()`,
        check: String.raw`
import numpy as np
ax = axes_of(0)
expect(len(ax) >= 1, "I couldn't find any axes in your figure.")
lines = ax[0].get_lines()
expect(len(lines) >= 1, "There's no line on the plot - use plt.plot(t, temp).")
x, y = lines[0].get_data()
expect(len(x) == 97, "The line should have 97 points: plot t against temp.")
expect(np.allclose(np.asarray(x, float), np.linspace(0, 24, 97)), "Put t on the x-axis (the first argument to plt.plot).")
`
      },
      {
        id: "6.2", title: "Label everything",
        prompt: String.raw`<p>Plot the same line again, but this time add an x-axis label, a y-axis label (include units) and a title.</p>`,
        starter: String.raw`import numpy as np
import matplotlib.pyplot as plt

t = np.linspace(0, 24, 97)
temp = 18 + 5 * np.sin((t - 9) / 24 * 2 * np.pi)

plt.plot(t, temp)
# add labels and a title

plt.show()
`,
        hint: String.raw`plt.xlabel("Hour of day"), plt.ylabel("Temperature (C)"), plt.title("...")`,
        solution: String.raw`import numpy as np
import matplotlib.pyplot as plt

t = np.linspace(0, 24, 97)
temp = 18 + 5 * np.sin((t - 9) / 24 * 2 * np.pi)

plt.plot(t, temp)
plt.xlabel("Hour of day")
plt.ylabel("Temperature (C)")
plt.title("A simulated day")
plt.show()`,
        check: String.raw`
ax = axes_of(0)[0]
expect(len(ax.get_lines()) >= 1, "Keep the line plot.")
expect(ax.get_xlabel().strip() != "", "Add an x-axis label with plt.xlabel(...).")
expect(ax.get_ylabel().strip() != "", "Add a y-axis label with plt.ylabel(...).")
expect(ax.get_title().strip() != "", "Add a title with plt.title(...).")
SUCCESS = "Labelled and readable - good habit."
`
      },
      {
        id: "6.3", title: "Scatter plot",
        prompt: String.raw`<p>Does more water mean more growth? Load <code>plant_growth_data.csv</code> and make a <b>scatter</b> plot of water (x) against growth (y), with both axes labelled.</p>`,
        starter: String.raw`import pandas as pd
import matplotlib.pyplot as plt

df = pd.read_csv("plant_growth_data.csv")

`,
        hint: String.raw`plt.scatter(df["Water (ml/day)"], df["Plant Growth (cm)"])`,
        solution: String.raw`import pandas as pd
import matplotlib.pyplot as plt

df = pd.read_csv("plant_growth_data.csv")

plt.scatter(df["Water (ml/day)"], df["Plant Growth (cm)"])
plt.xlabel("Water (ml/day)")
plt.ylabel("Growth (cm)")
plt.title("Water vs growth")
plt.show()`,
        check: String.raw`
import numpy as np, pandas as pd
df = pd.read_csv("plant_growth_data.csv")
ax = axes_of(0)[0]
pts = [c for c in ax.collections if len(c.get_offsets()) > 0]
expect(pts, "I couldn't find a scatter plot - use plt.scatter(x, y).")
off = np.asarray(pts[0].get_offsets(), float)
expect(len(off) == 50, f"The scatter should have 50 points (one per plant), it has {len(off)}.")
expect(np.allclose(np.sort(off[:, 0]), np.sort(df["Water (ml/day)"].to_numpy())), "Put water on the x-axis and growth on the y-axis.")
expect(ax.get_xlabel().strip() and ax.get_ylabel().strip(), "Label both axes.")
`
      },
      {
        id: "6.4", title: "Histogram",
        prompt: String.raw`<p>How are the logged temperatures distributed? Make a histogram of the <code>temperature_c</code> column of <code>clean</code> with <b>20 bins</b>, and label the x-axis.</p>`,
        starter: String.raw`import pandas as pd
import matplotlib.pyplot as plt

clean = pd.read_csv("datalog.csv").dropna()

`,
        hint: String.raw`plt.hist(clean["temperature_c"], bins=20)`,
        solution: String.raw`import pandas as pd
import matplotlib.pyplot as plt

clean = pd.read_csv("datalog.csv").dropna()

plt.hist(clean["temperature_c"], bins=20)
plt.xlabel("Temperature (C)")
plt.ylabel("Number of readings")
plt.title("Logged temperatures")
plt.show()`,
        check: String.raw`
ax = axes_of(0)[0]
bars = ax.patches
expect(len(bars) > 0, "I couldn't find a histogram - use plt.hist(...).")
expect(len(bars) == 20, f"Use 20 bins (bins=20) - your histogram has {len(bars)}.")
total = sum(b.get_height() for b in bars)
expect(abs(total - 274) < 0.5, "The histogram should count the 274 temperatures in clean.")
expect(ax.get_xlabel().strip() != "", "Label the x-axis.")
`
      },
      {
        id: "6.5", title: "Comparing sites over time",
        prompt: String.raw`<p>Plot temperature over time with <b>one line per site</b>, each with a <code>label</code>, and add a legend. The timestamps have been converted to real dates for you so the x-axis looks right.</p>
<p>Hint: loop over <code>clean["site"].unique()</code> and select each site's rows inside the loop.</p>`,
        starter: String.raw`import pandas as pd
import matplotlib.pyplot as plt

clean = pd.read_csv("datalog.csv").dropna()
clean["timestamp"] = pd.to_datetime(clean["timestamp"])

plt.figure(figsize=(9, 4))
for site in clean["site"].unique():
    part = clean[clean["site"] == site]
    # plot this site's temperature against its timestamp, with label=site


plt.ylabel("Temperature (C)")
plt.show()
`,
        hint: String.raw`Inside the loop: plt.plot(part["timestamp"], part["temperature_c"], label=site). After the loop: plt.legend()`,
        solution: String.raw`import pandas as pd
import matplotlib.pyplot as plt

clean = pd.read_csv("datalog.csv").dropna()
clean["timestamp"] = pd.to_datetime(clean["timestamp"])

plt.figure(figsize=(9, 4))
for site in clean["site"].unique():
    part = clean[clean["site"] == site]
    plt.plot(part["timestamp"], part["temperature_c"], label=site)

plt.legend()
plt.ylabel("Temperature (C)")
plt.title("Temperature at each site")
plt.show()`,
        check: String.raw`
ax = axes_of(0)[0]
lines = ax.get_lines()
expect(len(lines) >= 3, f"There should be one line per site (3), I found {len(lines)}.")
leg = ax.get_legend()
expect(leg is not None, "Add a legend with plt.legend() so readers know which line is which.")
names = {t.get_text() for t in leg.get_texts()}
expect({"greenhouse", "field", "forest"} <= names, "Give each line label=site so the legend shows the site names.")
`
      },
      {
        id: "6.6", title: "Bar chart",
        prompt: String.raw`<p>Show the mean temperature of each site as a <b>bar chart</b>, with a y-axis label. <code>site_means</code> has been calculated for you.</p>`,
        starter: String.raw`import pandas as pd
import matplotlib.pyplot as plt

clean = pd.read_csv("datalog.csv").dropna()
site_means = clean.groupby("site")["temperature_c"].mean()

`,
        hint: String.raw`plt.bar(site_means.index, site_means.values)`,
        solution: String.raw`import pandas as pd
import matplotlib.pyplot as plt

clean = pd.read_csv("datalog.csv").dropna()
site_means = clean.groupby("site")["temperature_c"].mean()

plt.bar(site_means.index, site_means.values, color="darkred")
plt.ylabel("Mean temperature (C)")
plt.title("Mean temperature by site")
plt.show()`,
        check: String.raw`
import numpy as np, pandas as pd
ref = pd.read_csv("datalog.csv").dropna().groupby("site")["temperature_c"].mean()
ax = axes_of(0)[0]
bars = ax.patches
expect(len(bars) == 3, f"There should be 3 bars, one per site - found {len(bars)}.")
h = sorted(b.get_height() for b in bars)
expect(np.allclose(h, sorted(ref.values)), "The bar heights should be the mean temperature of each site.")
expect(ax.get_ylabel().strip() != "", "Label the y-axis.")
`
      },
      {
        id: "6.7", title: "Subplots",
        prompt: String.raw`<p>Make one figure with <b>two panels side by side</b> using <code>plt.subplots(1, 2)</code>:</p>
<ul><li>left: a scatter of <code>temperature_c</code> (x) against <code>humidity_pct</code> (y)</li>
<li>right: a histogram of <code>light_lux</code></li></ul>
<p>Give each panel a title.</p>`,
        starter: String.raw`import pandas as pd
import matplotlib.pyplot as plt

clean = pd.read_csv("datalog.csv").dropna()

fig, axes = plt.subplots(1, 2, figsize=(10, 4))

plt.tight_layout()
plt.show()
`,
        hint: String.raw`axes[0].scatter(...); axes[0].set_title(...); axes[1].hist(...); axes[1].set_title(...)`,
        solution: String.raw`import pandas as pd
import matplotlib.pyplot as plt

clean = pd.read_csv("datalog.csv").dropna()

fig, axes = plt.subplots(1, 2, figsize=(10, 4))
axes[0].scatter(clean["temperature_c"], clean["humidity_pct"], s=10)
axes[0].set_xlabel("Temperature (C)")
axes[0].set_ylabel("Humidity (%)")
axes[0].set_title("Temperature vs humidity")
axes[1].hist(clean["light_lux"], bins=20)
axes[1].set_xlabel("Light (lux)")
axes[1].set_title("Light levels")

plt.tight_layout()
plt.show()`,
        check: String.raw`
ax = axes_of(0)
expect(len(ax) == 2, f"The figure should have 2 panels - found {len(ax)}. Use fig, axes = plt.subplots(1, 2).")
left, right = ax[0], ax[1]
pts = [c for c in left.collections if len(c.get_offsets()) > 0]
expect(pts and len(pts[0].get_offsets()) == 274, "The left panel should be a scatter of temperature vs humidity (274 points) - axes[0].scatter(...).")
expect(len(right.patches) > 0, "The right panel should be a histogram of light_lux - axes[1].hist(...).")
expect(left.get_title().strip() and right.get_title().strip(), "Give both panels a title with set_title(...).")
`
      },
    ]
  },

  // ======================================================================
  {
    id: "m7",
    title: "Capstone: from raw log to insight",
    blurb: "Put it all together: load, clean, summarise and visualise a real-style dataset.",
    lesson: [
      { html: String.raw`
<p>Time to work the whole pipeline yourself - the same steps you'll take with any dataset before training a model:</p>
<ol><li><b>Load</b> the raw data</li><li><b>Inspect</b> it: size, columns, types, gaps</li><li><b>Clean</b> it: remove or fix bad values, convert types</li>
<li><b>Summarise</b>: averages, groups, correlations</li><li><b>Visualise</b>: make the patterns visible</li></ol>
<p>Two new tools: <code>pd.to_datetime()</code> turns text like "2026-06-01 13:00" into real dates (giving you <code>.dt.date</code>, <code>.dt.hour</code> and so on), and <code>.corr()</code> measures how strongly two columns move together, from -1 to 1.</p>` },
      { example: String.raw`import pandas as pd

log = pd.read_csv("datalog.csv")
print(log.dtypes)
log["timestamp"] = pd.to_datetime(log["timestamp"])
print(log["timestamp"].dt.hour.head())
print(log["light_lux"].corr(log["temperature_c"]))` },
    ],
    tasks: [
      {
        id: "7.1", title: "Load and clean",
        prompt: String.raw`<p>Starting from nothing: load <code>datalog.csv</code> into <code>log</code>, remove incomplete rows, and convert the <code>timestamp</code> column to datetimes. Keep the result in <code>log</code>.</p>`,
        starter: String.raw``,
        hint: String.raw`log = log.dropna(), then log["timestamp"] = pd.to_datetime(log["timestamp"])`,
        solution: String.raw`import pandas as pd

log = pd.read_csv("datalog.csv")
log = log.dropna()
log["timestamp"] = pd.to_datetime(log["timestamp"])
print(log.shape)
print(log.dtypes)`,
        check: String.raw`
import pandas as pd
log = need("log", pd.DataFrame)
expect(log.shape == (274, 5), f"log should have 274 complete rows and 5 columns after cleaning - it has shape {log.shape}.")
expect(pd.api.types.is_datetime64_any_dtype(log["timestamp"]), "Convert the timestamp column with pd.to_datetime(...).")
`
      },
      {
        id: "7.2", title: "Daily summaries",
        prompt: String.raw`<p>Using your cleaned <code>log</code>:</p>
<ul><li>add a <code>date</code> column from <code>log["timestamp"].dt.date</code></li>
<li><code>daily</code> - the mean temperature on each date (all sites together)</li>
<li><code>r</code> - the correlation between <code>temperature_c</code> and <code>humidity_pct</code></li></ul>
<p>Print them - is the correlation positive or negative? Does that make physical sense?</p>`,
        starter: String.raw`import pandas as pd

log = pd.read_csv("datalog.csv").dropna()
log["timestamp"] = pd.to_datetime(log["timestamp"])

`,
        hint: String.raw`daily = log.groupby("date")["temperature_c"].mean(); r = log["temperature_c"].corr(log["humidity_pct"])`,
        solution: String.raw`import pandas as pd

log = pd.read_csv("datalog.csv").dropna()
log["timestamp"] = pd.to_datetime(log["timestamp"])

log["date"] = log["timestamp"].dt.date
daily = log.groupby("date")["temperature_c"].mean()
r = log["temperature_c"].corr(log["humidity_pct"])
print(daily)
print("Correlation:", round(r, 2))`,
        check: String.raw`
import numpy as np, pandas as pd
ref = pd.read_csv("datalog.csv").dropna()
ref["timestamp"] = pd.to_datetime(ref["timestamp"])
log = need("log", pd.DataFrame)
expect("date" in log.columns, "Add a date column: log[\"date\"] = log[\"timestamp\"].dt.date")
d = need("daily", pd.Series)
want = ref.groupby(ref["timestamp"].dt.date)["temperature_c"].mean()
expect(len(d) == 4, f"daily should have one value per date (4 days) - it has {len(d)}.")
expect(np.allclose(np.asarray(d.values, float), want.values), "daily should be the mean temperature for each date.")
expect(close(need("r"), ref["temperature_c"].corr(ref["humidity_pct"])), "r should be the correlation between temperature_c and humidity_pct, using .corr().")
SUCCESS = "Strongly negative: as air warms it can hold more water, so relative humidity drops. Your data agrees with physics!"
`
      },
      {
        id: "7.3", title: "The final figure",
        prompt: String.raw`<p>Make a two-panel figure that tells the dataset's story:</p>
<ul><li><b>left</b>: temperature over time, one line per site, with a legend</li>
<li><b>right</b>: a scatter of temperature (x) against humidity (y)</li></ul>
<p>Every panel needs x and y labels. Make it something you'd be happy to put in a report.</p>`,
        starter: String.raw`import pandas as pd
import matplotlib.pyplot as plt

log = pd.read_csv("datalog.csv").dropna()
log["timestamp"] = pd.to_datetime(log["timestamp"])

fig, axes = plt.subplots(1, 2, figsize=(12, 4))

plt.tight_layout()
plt.show()
`,
        hint: String.raw`Combine tasks 6.5 and 6.7: loop over sites calling axes[0].plot(..., label=site), then axes[0].legend(); axes[1].scatter(...). Label with set_xlabel / set_ylabel.`,
        solution: String.raw`import pandas as pd
import matplotlib.pyplot as plt

log = pd.read_csv("datalog.csv").dropna()
log["timestamp"] = pd.to_datetime(log["timestamp"])

fig, axes = plt.subplots(1, 2, figsize=(12, 4))
for site in log["site"].unique():
    part = log[log["site"] == site]
    axes[0].plot(part["timestamp"], part["temperature_c"], label=site)
axes[0].set_xlabel("Date")
axes[0].set_ylabel("Temperature (C)")
axes[0].set_title("Temperature by site")
axes[0].legend()
axes[0].tick_params(axis="x", rotation=30)

axes[1].scatter(log["temperature_c"], log["humidity_pct"], s=10, alpha=0.6)
axes[1].set_xlabel("Temperature (C)")
axes[1].set_ylabel("Humidity (%)")
axes[1].set_title("Warmer air, lower humidity")

plt.tight_layout()
plt.show()`,
        check: String.raw`
ax = axes_of(0)
expect(len(ax) == 2, f"Your figure should have 2 panels - found {len(ax)}.")
left, right = ax
expect(len(left.get_lines()) >= 3, "The left panel needs one line per site (3 lines).")
expect(left.get_legend() is not None, "Add a legend to the left panel: axes[0].legend().")
pts = [c for c in right.collections if len(c.get_offsets()) > 0]
expect(pts and len(pts[0].get_offsets()) == 274, "The right panel should be a scatter of temperature vs humidity for all 274 cleaned readings.")
for name, a in (("left", left), ("right", right)):
    expect(a.get_xlabel().strip() and a.get_ylabel().strip(), f"Give the {name} panel both an x and a y label.")
SUCCESS = "That's the whole pipeline: load, inspect, clean, summarise, visualise. You're ready for machine learning!"
`
      },
    ]
  },
  ]
};
