/*
 * Intro to Robotics - course content.
 *
 * Each task has a `world` (the arena the robot drives in) and a Python `check`
 * that runs after the learner's code. Worlds use metres; x is right, y is up,
 * angles in degrees anticlockwise. World keys:
 *   arena [w, h], start [x, y, heading], duration (s), lights [[x, y, power?]],
 *   boxes [[cx, cy, w, h]], cylinders [[x, y, r]], lines [{points: [[x,y],...], closed}],
 *   zones [[x, y, r]] (painted targets), left_gain/right_gain (motor strength),
 *   noise (sensor noise scale), trials [{label, ...overrides}] (checked one by one).
 *
 * Checker helpers: runs (one per trial), run (= runs[0]), ns, out, code,
 *   expect(cond, msg, r), need(name), need_func(name), close(a, b, tol),
 *   uses("While", ...), calls("name"), simulate(fn, label, **world_overrides), math.
 * A run has: x, y, heading, final, frames, bumps, prints, dist_to(p), min_dist_to(p),
 *   reached(p, r), time_reached(p, r), stopped(), speed_at_end(), visited_in_order(points, r),
 *   line_offsets(i), min_clearance(), path_length(), ns, out, sim.
 * Frame columns: t, x, y, theta, wheelL, wheelR, cmdL, cmdR, lightL, lightR, distF, distL,
 *   distR, lineL, lineR, bump, heading, encL, encR.
 *
 * Content lives in String.raw template literals: avoid backticks and "${" inside.
 */
(function () {
  // A helper the learner writes in module 1 and is given from module 2 on.
  const DRIVE = String.raw`def drive(left, right):
    """Set both wheels at once: -100 (full reverse) to 100 (full forwards)."""
    left = max(-100, min(100, left))
    right = max(-100, min(100, right))
    bot.motorOn(3, "f" if left >= 0 else "r", abs(left))
    bot.motorOn(4, "f" if right >= 0 else "r", abs(right))
`;

  // More helpers handed to the learner in later modules (they write these in module 2).
  const TURN = String.raw`def turn(degrees):
    """Turn on the spot: positive = left, negative = right."""
    target = bot.heading() + degrees
    error = target - bot.heading()
    while abs(error) > 1:
        speed = max(20, min(50, abs(error)))
        if error > 0:
            drive(-speed, speed)
        else:
            drive(speed, -speed)
        wait(0.01)
        error = target - bot.heading()
    bot.stop()
`;
  const DRIVE_CM = String.raw`TICKS_PER_CM = 40 / (2 * 3.14159 * 3.3)


def drive_cm(cm, speed=50):
    """Drive forwards cm centimetres, keeping straight with the encoders."""
    start_l, start_r = bot.encoder("left"), bot.encoder("right")
    target = cm * TICKS_PER_CM
    while True:
        dl = bot.encoder("left") - start_l
        dr = bot.encoder("right") - start_r
        if (dl + dr) / 2 >= target:
            break
        error = dl - dr
        drive(speed - 3 * error, speed + 3 * error)
        wait(0.01)
    bot.stop()
`;

  // A stadium-shaped line-following track.
  function stadium(cx, cy, half, r, n) {
    const pts = [];
    for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + Math.PI * i / n; pts.push([+(cx + half + r * Math.cos(a)).toFixed(4), +(cy + r * Math.sin(a)).toFixed(4)]); }
    for (let i = 0; i <= n; i++) { const a = Math.PI / 2 + Math.PI * i / n; pts.push([+(cx - half + r * Math.cos(a)).toFixed(4), +(cy + r * Math.sin(a)).toFixed(4)]); }
    return pts;
  }
  const TRACK = stadium(0, 0, 0.5, 0.35, 18);

  // Maze: 4 x 3 cells of 50 cm. Walls listed as boxes [cx, cy, w, h].
  const C = 0.5, T = 0.03;
  const hWall = (col, row, len) => [-1 + col * C + len * C / 2, -0.75 + row * C, len * C + T, T];   // along x, at row line
  const vWall = (col, row, len) => [-1 + col * C, -0.75 + row * C + len * C / 2, T, len * C + T];   // along y, at col line
  const MAZE = [hWall(0, 1, 2), hWall(3, 1, 1), hWall(1, 2, 2), vWall(1, 2, 1), vWall(3, 0, 1), vWall(2, 1, 1)];
  window.ROBO_HELPERS = { DRIVE, TURN, DRIVE_CM };

  window.ROBO_COURSE = {
    id: "irb",
    title: "Intro to Robotics",
    subtitle: "Wheeled robots: motor control, sensing and autonomous behaviour",
    author: "Dexter Shepherd",
    modules: [

    // ====================================================================
    {
      id: "m1",
      title: "Motors and movement",
      blurb: "Drive a two-wheeled robot: forwards, backwards, spinning and curving.",
      lesson: [
        { html: String.raw`
<p>Welcome to the robot lab! Everything here runs in your browser: you write Python on the left, press <b>Run</b>, and watch a 3D simulation of an <a href="../../tutorials/openEduBot.html">OpenEduBot</a>-style robot carry out your code. Drag the 3D view to look around, scroll or pinch to zoom, and use the playback controls to replay or slow things down.</p>
<p>Pass every task to unlock the next module and, at the end, your certificate. Progress is saved on this device.</p>
<h3>The robot</h3>
<p>The robot has two wheels, each driven by its own motor, plus a little ball caster at the back. It steers like a tank: <b>differential drive</b>. Both wheels forwards = straight ahead. One faster than the other = a curve. One forwards and one backwards = a spin on the spot.</p>
<p>A motor is switched on with <code>bot.motorOn(motor, direction, speed)</code>:</p>
<ul><li><code>motor</code> - <code>3</code> is the left wheel, <code>4</code> the right wheel</li>
<li><code>direction</code> - <code>"f"</code> forwards or <code>"r"</code> reverse</li>
<li><code>speed</code> - from 0 to 100 (%)</li></ul>
<p>A motor keeps doing what you last told it until you change it. <code>wait(seconds)</code> lets the robot carry on for a while (<code>time.sleep()</code> works too), and <code>bot.stop()</code> stops both wheels.</p>` },
        { example: String.raw`bot.motorOn(3, "f", 60)   # left wheel forwards at 60%
bot.motorOn(4, "f", 60)   # right wheel forwards at 60%
wait(2)                   # keep going for 2 seconds
bot.stop()

print("Done driving at", bot.time(), "seconds")`,
          world: { arena: [2.0, 1.2], start: [-0.6, 0, 0], duration: 5 } },
        { html: String.raw`
<h3>Turning</h3>
<p>Run the wheels in opposite directions and the robot spins on the spot. Different speeds in the same direction give a curve - the bigger the difference, the tighter the curve. Try changing the numbers below.</p>` },
        { example: String.raw`# spin left: left wheel back, right wheel forwards
bot.motorOn(3, "r", 50)
bot.motorOn(4, "f", 50)
wait(1)

# a gentle curve to the right
bot.motorOn(3, "f", 80)
bot.motorOn(4, "f", 50)
wait(3)
bot.stop()`,
          world: { arena: [2.0, 1.6], start: [-0.3, -0.2, 0], duration: 6 } },
      ],
      tasks: [
        {
          id: "1.1", title: "First drive",
          prompt: String.raw`<p>Drive forwards and <b>stop inside the green zone</b>. You'll need both motors on, a <code>wait()</code>, and a <code>bot.stop()</code>. Experiment with the time (or speed) until you land in the zone.</p>`,
          world: { arena: [2.0, 1.0], start: [-0.75, 0, 0], zones: [[-0.3, 0, 0.1]], duration: 8 },
          starter: String.raw`bot.motorOn(3, "f", 60)   # left wheel
# switch on the right wheel (motor 4) too

wait(1)
bot.stop()
`,
          hint: String.raw`Add bot.motorOn(4, "f", 60) and try a longer wait - around 3 seconds at 60%.`,
          solution: String.raw`bot.motorOn(3, "f", 60)
bot.motorOn(4, "f", 60)
wait(2.9)
bot.stop()`,
          check: String.raw`
r = run
expect(r.path_length() > 0.1, "The robot hardly moved - switch on both motors (3 and 4) with direction \"f\".", r)
expect(abs(r.heading) < 10, "The robot turned instead of driving straight - give both motors the same direction and speed.", r)
expect(r.stopped(), "The robot didn't stop - finish with bot.stop().", r)
expect(r.dist_to((-0.3, 0)) <= 0.1, f"The robot stopped {abs(r.x + 0.3) * 100:.0f} cm {'short of' if r.x < -0.3 else 'past'} the middle of the zone. Adjust your wait() time.", r)
SUCCESS = "Parked in the zone. Notice it takes a moment to speed up and slow down - real motors aren't instant."
`
        },
        {
          id: "1.2", title: "Reverse into the garage",
          prompt: String.raw`<p>The robot is facing away from its garage. <b>Reverse</b> into the garage and stop inside the zone, without touching the walls.</p>`,
          world: { arena: [2.0, 1.0], start: [0.35, 0, 0], zones: [[-0.3, 0, 0.1]], duration: 10,
                   boxes: [[-0.38, 0.17, 0.4, 0.03], [-0.38, -0.17, 0.4, 0.03], [-0.6, 0, 0.03, 0.37]] },
          starter: String.raw``,
          hint: String.raw`Use direction "r" on both motors. At 60% the robot covers about 15 cm per second.`,
          solution: String.raw`bot.motorOn(3, "r", 60)
bot.motorOn(4, "r", 60)
wait(4.1)
bot.stop()`,
          check: String.raw`
r = run
expect(r.x < 0.3, "The robot needs to go backwards - use direction \"r\" for both motors.", r)
expect(r.bumps == 0 and r.min_clearance() > 0, "The robot touched the garage walls. Keep both wheels at the same speed so it reverses straight.", r)
expect(r.stopped(), "Finish with bot.stop().", r)
expect(r.dist_to((-0.3, 0)) <= 0.1, f"Stopped {abs(r.x + 0.3) * 100:.0f} cm from the middle of the zone - adjust your timing.", r)
`
        },
        {
          id: "1.3", title: "Spin on the spot",
          prompt: String.raw`<p>Turn the robot <b>90&deg; to the left</b> (anticlockwise) on the spot, then stop. It should end up facing the arrow on the floor, without moving away from where it started.</p>
<p>The readout under the 3D view shows the robot's heading as it turns.</p>`,
          world: { chart: "heading", arena: [1.4, 1.4], start: [0, 0, 0], zones: [[0, 0.4, 0.08]], duration: 5 },
          starter: String.raw`# One wheel forwards, the other in reverse...
`,
          hint: String.raw`Left wheel "r", right wheel "f", both 50%, for a bit less than a second.`,
          solution: String.raw`bot.motorOn(3, "r", 50)
bot.motorOn(4, "f", 50)
wait(0.84)
bot.stop()`,
          check: String.raw`
r = run
expect(abs(r.heading) > 20, "The robot didn't turn. Run one wheel forwards and the other backwards.", r)
expect(r.heading > 0, "That turned right (clockwise). To turn left, run the LEFT wheel in reverse and the RIGHT wheel forwards.", r)
expect(math.hypot(r.x, r.y) < 0.05, "The robot drove away instead of spinning on the spot - use the same speed on both wheels, in opposite directions.", r)
expect(r.stopped(), "Finish with bot.stop().", r)
expect(80 <= r.heading <= 100, f"The robot turned {r.heading:.0f} degrees - aim for 90 (between 80 and 100 is fine). Adjust the wait time.", r)
`
        },
        {
          id: "1.4", title: "Curve round the corner",
          prompt: String.raw`<p>A block is in the way of the direct route. Drive a smooth <b>curve</b> (both wheels forwards, at different speeds) round the block and stop in the zone.</p>
<p>Which wheel should be faster to curve left?</p>`,
          world: { arena: [1.8, 1.4], start: [-0.6, -0.4, 0], boxes: [[-0.3, 0, 0.16, 0.16]], zones: [[0, 0.2, 0.12]], duration: 10 },
          starter: String.raw`bot.motorOn(3, "f", 70)
bot.motorOn(4, "f", 70)   # change the speeds to make a curve
wait(4)
bot.stop()
`,
          hint: String.raw`To curve left, the right (outside) wheel must go faster. Try left 70, right 83 for about 4.4 seconds.`,
          solution: String.raw`bot.motorOn(3, "f", 70)
bot.motorOn(4, "f", 83)
wait(4.4)
bot.stop()`,
          check: String.raw`
r = run
curved = any(f[6] > 0.15 and f[7] > 0.15 and abs(f[6] - f[7]) > 0.05 for f in r.frames)
expect(curved, "Make a curve: both wheels forwards, but at different speeds.", r)
expect(r.bumps == 0 and r.min_clearance() > 0, "The robot hit something - make the curve wider or narrower.", r)
expect(r.stopped(), "Finish with bot.stop().", r)
expect(r.dist_to((0, 0.2)) <= 0.12, f"The robot ended {r.dist_to((0, 0.2)) * 100:.0f} cm from the middle of the zone. Tweak the speeds and time.", r)
`
        },
        {
          id: "1.5", title: "A drive() helper",
          prompt: String.raw`<p>Calling <code>motorOn</code> twice with directions every time gets tedious. Write a function <code>drive(left, right)</code> where each value is from <b>-100 to 100</b>: positive means forwards, negative means reverse.</p>
<ul><li><code>drive(60, 60)</code> - straight ahead</li><li><code>drive(-50, 50)</code> - spin left</li>
<li>values beyond &plusmn;100 should be <b>clamped</b> (so <code>drive(150, -150)</code> acts like <code>drive(100, -100)</code>)</li></ul>
<p>You'll use this helper for the rest of the course.</p>`,
          world: { arena: [1.6, 1.2], start: [0, 0, 0], duration: 4 },
          starter: String.raw`def drive(left, right):
    # work out the direction and size for each wheel, then call bot.motorOn
    pass


drive(60, 60)
wait(1)
drive(-50, 50)
wait(1)
bot.stop()
`,
          hint: String.raw`Direction: "f" if left >= 0 else "r". Speed: abs(left). Clamp first with max(-100, min(100, left)).`,
          solution: DRIVE + String.raw`

drive(60, 60)
wait(1)
drive(-50, 50)
wait(1)
bot.stop()`,
          check: String.raw`
drive = need_func("drive")
def straight():
    drive(60, 60); wait(1.5); bot.stop()
r = simulate(straight, "drive(60, 60)")
expect(r.x > 0.15 and abs(r.heading) < 3, "drive(60, 60) should drive straight forwards.", r)
def back():
    drive(-60, -60); wait(1.5); bot.stop()
r = simulate(back, "drive(-60, -60)")
expect(r.x < -0.15 and abs(r.heading) < 3, "drive(-60, -60) should reverse in a straight line.", r)
def spin():
    drive(-50, 50); wait(0.8); bot.stop()
r = simulate(spin, "drive(-50, 50)")
expect(r.heading > 40 and math.hypot(r.x, r.y) < 0.03, "drive(-50, 50) should spin left on the spot.", r)
def big():
    drive(150, -150); wait(0.5); bot.stop()
r = simulate(big, "drive(150, -150)")
expect(r.heading < -40, "drive(150, -150) should spin right at full speed - clamp values to the -100..100 range.", r)
SUCCESS = "Your drive() helper works - it's provided for you from now on."
`
        },
        {
          id: "1.6", title: "Drive a square",
          prompt: String.raw`<p>Drive a square with sides of about 40 cm, passing through each corner zone in turn and ending back where you started.</p>
<p>Write two functions, <code>forward()</code> (one side) and <code>turn_left()</code> (90&deg;), and use a <code>for</code> loop to repeat them four times.</p>`,
          world: { arena: [1.4, 1.4], start: [-0.2, -0.2, 0], duration: 20,
                   zones: [[0.2, -0.2, 0.1], [0.2, 0.2, 0.1], [-0.2, 0.2, 0.1]] },
          starter: DRIVE + String.raw`

def forward():
    drive(60, 60)
    wait(1)      # how long for 40 cm?
    bot.stop()


def turn_left():
    pass         # spin 90 degrees left


# repeat 4 times...
`,
          hint: String.raw`At 60% a 40 cm side takes about 2.55 s. A 90 degree spin at 50% takes about 0.84 s (from task 1.3). for i in range(4): forward(); turn_left()`,
          solution: DRIVE + String.raw`

def forward():
    drive(60, 60)
    wait(2.55)
    bot.stop()


def turn_left():
    drive(-50, 50)
    wait(0.84)
    bot.stop()


for i in range(4):
    forward()
    turn_left()`,
          check: String.raw`
r = run
expect(uses("For", "While"), "Use a loop to repeat the side-and-turn four times.", r)
corners = [(0.2, -0.2), (0.2, 0.2), (-0.2, 0.2)]
n = r.visited_in_order(corners, 0.1)
expect(n == 3, f"The robot only reached {n} of the 3 corner zones (in order). Check the side length and the 90 degree turn.", r)
expect(r.dist_to((-0.2, -0.2)) <= 0.12, f"The robot finished {r.dist_to((-0.2, -0.2)) * 100:.0f} cm from its start point - it should get back to where it started.", r)
SUCCESS = "A square! Small errors in each turn add up, which is why real robots use sensors - coming up next."
`
        },
      ]
    },

    // ====================================================================
    {
      id: "m2",
      title: "Motor control",
      blurb: "Real motors are imperfect: deadbands, mismatched motors, encoders and gyros.",
      lesson: [
        { html: String.raw`
<h3>Real motors aren't perfect</h3>
<p>So far the motors have been ideal twins. Real ones aren't: they need a minimum power to overcome friction (the <b>deadband</b>), two "identical" motors run at slightly different speeds, and batteries run down. Timing alone (<em>open-loop</em> control) can't cope with that. Instead we measure what actually happened and correct for it (<em>closed-loop</em> control).</p>
<h3>Encoders and gyros</h3>
<ul><li><code>bot.encoder("left")</code> / <code>bot.encoder("right")</code> - a running count of <b>ticks</b> as each wheel turns: 40 ticks per wheel revolution (a wheel is 6.6 cm across, so 40 ticks = 20.7 cm of travel). Reversing counts down.</li>
<li><code>bot.heading()</code> - how far the robot has turned since the start, in degrees (from a gyroscope). Anticlockwise (left) is positive.</li>
<li><code>bot.time()</code> - seconds since the start.</li></ul>
<p>From now on the <code>drive(left, right)</code> helper you wrote is included at the top of each task.</p>` },
        { example: DRIVE + String.raw`

drive(50, 50)
for i in range(5):
    wait(0.5)
    print("t =", bot.time(), " left ticks:", bot.encoder("left"), " right ticks:", bot.encoder("right"))
drive(-40, 40)
wait(1)
bot.stop()
print("Heading:", bot.heading(), "degrees")`,
          world: { arena: [2.0, 1.2], start: [-0.6, 0, 0], duration: 5 } },
        { html: String.raw`
<h3>Feedback loops</h3>
<p>The heart of robot control is a loop that keeps <b>sensing</b>, <b>deciding</b> and <b>acting</b>:</p>` },
        { example: DRIVE + String.raw`

target = 90   # degrees
while bot.heading() < target:
    drive(-35, 35)        # keep turning left...
    wait(0.01)            # ...checking 100 times a second
bot.stop()
print("Stopped at", bot.heading())`,
          world: { arena: [1.2, 1.2], start: [0, 0, 0], duration: 5 } },
      ],
      tasks: [
        {
          id: "2.1", title: "Find the deadband",
          prompt: String.raw`<p>What's the slowest speed that actually turns the wheel? Write a loop that tries speeds <code>0, 5, 10, 15, ...</code> up to 100 on the <b>left</b> motor, running each for 0.5 s and using the encoder to see whether the wheel moved.</p>
<p>Store the smallest speed that moves the wheel in <code>min_speed</code>, and print it.</p>`,
          world: { chart: "encoder", arena: [3.0, 1.0], start: [-1.2, 0, 0], duration: 15 },
          starter: String.raw`min_speed = None

for speed in range(0, 101, 5):
    before = bot.encoder("left")
    bot.motorOn(3, "f", speed)
    wait(0.5)
    # did the encoder change?

bot.stop()
print("Slowest speed that moves:", min_speed)
`,
          hint: String.raw`Inside the loop: if bot.encoder("left") != before and min_speed is None: min_speed = speed`,
          solution: String.raw`min_speed = None

for speed in range(0, 101, 5):
    before = bot.encoder("left")
    bot.motorOn(3, "f", speed)
    wait(0.5)
    if bot.encoder("left") != before and min_speed is None:
        min_speed = speed

bot.stop()
print("Slowest speed that moves:", min_speed)`,
          check: String.raw`
m = need("min_speed")
expect(calls("encoder"), "Use bot.encoder(\"left\") to tell whether the wheel moved.", run)
expect(m is not None, "min_speed is still None - set it when the encoder count changes.", run)
expect(m == 20, f"min_speed is {m}, but the wheel first moves at 20%. Make sure you store the FIRST speed that moves it.", run)
SUCCESS = "The deadband is about 15%: below that, friction wins. Controllers must use speeds above it."
`
        },
        {
          id: "2.2", title: "The wonky robot",
          prompt: String.raw`<p>This robot's right motor is weaker than its left, so "straight ahead" curves off. Drive down the corridor to the zone at the far end <b>without touching the walls</b>.</p>
<p>Calibrate it: run it, watch which way it drifts, and give one motor a bit more speed than the other until it goes straight.</p>`,
          world: { arena: [2.0, 0.42], start: [-0.85, 0, 0], right_gain: 0.85, zones: [[0.75, 0, 0.1]], duration: 16 },
          starter: DRIVE + String.raw`
drive(60, 60)
wait(10.5)
bot.stop()
`,
          hint: String.raw`It drifts right, so the right wheel needs more power. Try drive(60, 68).`,
          solution: DRIVE + String.raw`
drive(60, 68)
wait(10.4)
bot.stop()`,
          check: String.raw`
r = run
expect(r.min_clearance() > 0, "The robot scraped a wall. Find the speeds that make it go straight.", r)
expect(r.dist_to((0.75, 0)) <= 0.1, f"The robot finished {r.dist_to((0.75, 0)) * 100:.0f} cm from the middle of the zone.", r)
SUCCESS = "Calibrated! But that only works for THIS robot on THIS battery charge - next we'll measure and correct as we go."
`
        },
        {
          id: "2.3", title: "Measured distances",
          prompt: String.raw`<p>Write <code>drive_cm(cm)</code> that drives forwards and stops after exactly <code>cm</code> centimetres, using the <b>encoders</b> instead of timing.</p>
<p>There are 40 ticks per wheel turn and a wheel turn moves the robot 2&pi; &times; 3.3 cm &asymp; 20.7 cm. Remember the encoder counts from the start of the run, so note its value when the function begins. It will be tested with several distances.</p>`,
          world: { chart: "encoder", arena: [2.4, 1.0], start: [-0.9, 0, 0], duration: 12 },
          starter: DRIVE + String.raw`
TICKS_PER_CM = 40 / (2 * 3.14159 * 3.3)


def drive_cm(cm):
    start = bot.encoder("left")
    target = cm * TICKS_PER_CM
    drive(50, 50)
    # keep going until the left encoder has moved 'target' ticks
    bot.stop()


drive_cm(50)
`,
          hint: String.raw`while bot.encoder("left") - start < target: wait(0.01)`,
          solution: DRIVE + String.raw`
TICKS_PER_CM = 40 / (2 * 3.14159 * 3.3)


def drive_cm(cm):
    start = bot.encoder("left")
    target = cm * TICKS_PER_CM
    drive(50, 50)
    while bot.encoder("left") - start < target:
        wait(0.01)
    bot.stop()


drive_cm(50)`,
          check: String.raw`
f = need_func("drive_cm")
expect(calls("encoder"), "Use the encoders (bot.encoder) to measure the distance, not a timer - timing goes wrong when the battery or floor changes.", run)
for cm in (30, 50, 85):
    r = simulate(lambda: (f(cm), wait(0.6)), f"drive_cm({cm})")
    moved = (r.x + 0.9) * 100
    expect(abs(moved - cm) <= 2.5, f"drive_cm({cm}) moved the robot {moved:.1f} cm - it should be within 2.5 cm of {cm}.", r)
r = simulate(lambda: (f(20), f(20), wait(0.6)), "drive_cm(20) twice")
moved = (r.x + 0.9) * 100
expect(abs(moved - 40) <= 3, f"Calling drive_cm(20) twice moved {moved:.1f} cm instead of 40. Measure from the encoder value when the function starts, not from zero.", r)
SHOW_LAST = True
SUCCESS = "Accurate to about a centimetre - that's closed-loop control."
`
        },
        {
          id: "2.4", title: "Gyro turns",
          prompt: String.raw`<p>Write <code>turn(degrees)</code> that turns on the spot by the given angle using <code>bot.heading()</code>: positive turns left, negative turns right. It will be tested with 90, -45 and 180, and must be accurate to within 5&deg;.</p>
<p>The motors take a moment to stop, so the robot overshoots. Turning slowly helps - turning fast and <em>slowing down as you get close</em> is even better.</p>`,
          world: { chart: "heading", arena: [1.2, 1.2], start: [0, 0, 0], duration: 8 },
          starter: DRIVE + String.raw`

def turn(degrees):
    target = bot.heading() + degrees
    # turn left or right until the heading reaches the target
    bot.stop()


turn(90)
`,
          hint: String.raw`error = target - bot.heading(). Loop while abs(error) > 1: speed = max(20, min(50, abs(error))); drive(-speed, speed) if error > 0 else drive(speed, -speed); wait(0.01)`,
          solution: DRIVE + String.raw`

def turn(degrees):
    target = bot.heading() + degrees
    error = target - bot.heading()
    while abs(error) > 1:
        speed = max(20, min(50, abs(error)))
        if error > 0:
            drive(-speed, speed)
        else:
            drive(speed, -speed)
        wait(0.01)
        error = target - bot.heading()
    bot.stop()


turn(90)`,
          check: String.raw`
f = need_func("turn")
for deg in (90, -45, 180):
    r = simulate(lambda: (f(deg), wait(0.5)), f"turn({deg})")
    expect(abs(r.heading - deg) <= 5, f"turn({deg}) turned {r.heading:.1f} degrees. Get within 5 - try slowing down near the target.", r)
    expect(math.hypot(r.x, r.y) < 0.03, f"turn({deg}) moved the robot - turn on the spot with opposite wheel directions.", r)
r = simulate(lambda: (f(90), f(90), wait(0.5)), "turn(90) twice")
expect(abs(r.heading - 180) <= 6, f"turn(90) twice turned {r.heading:.0f} degrees, not 180. Measure from the heading when the function starts.", r)
SHOW_LAST = True
SUCCESS = "Fast, accurate turns. Slowing down as the error shrinks is the idea behind proportional control."
`
        },
        {
          id: "2.5", title: "Straight with feedback",
          prompt: String.raw`<p>Back to the corridor - but this time it's tested on <b>two different robots</b> with different motor mismatches, so one fixed calibration won't work for both.</p>
<p>Use the encoders as you drive: if the left wheel has done more ticks than the right, the robot is veering right, so speed up the right wheel (and slow the left) a little. Reach the zone without touching a wall.</p>`,
          world: { chart: "encoder", arena: [2.0, 0.42], start: [-0.85, 0, 0], zones: [[0.75, 0, 0.1]], duration: 16,
                   trials: [{ label: "weak right motor", right_gain: 0.8 }, { label: "weak left motor", left_gain: 0.82 }] },
          starter: DRIVE + String.raw`
base = 60
k = 2      # how strongly to correct

while (bot.encoder("left") + bot.encoder("right")) / 2 < 300:
    error = bot.encoder("left") - bot.encoder("right")
    drive(base, base)      # use the error to adjust these
    wait(0.02)
bot.stop()
`,
          hint: String.raw`drive(base - k * error, base + k * error). If it still wobbles towards a wall, try a bigger k (around 5).`,
          solution: DRIVE + String.raw`
base = 60
k = 5

while (bot.encoder("left") + bot.encoder("right")) / 2 < 300:
    error = bot.encoder("left") - bot.encoder("right")
    drive(base - k * error, base + k * error)
    wait(0.02)
bot.stop()`,
          check: String.raw`
for r in runs:
    expect(r.min_clearance() > 0, "The robot touched a wall. Use the encoder difference to correct its course.", r)
    expect(r.dist_to((0.75, 0)) <= 0.1, f"The robot finished {r.dist_to((0.75, 0)) * 100:.0f} cm from the middle of the zone.", r)
SUCCESS = "One program, two different robots, both straight. That's the power of feedback."
`
        },
      ]
    },

    // ====================================================================
    {
      id: "m3",
      title: "Sensors",
      blurb: "Light sensors, distance sensors, line sensors - and their noise.",
      lesson: [
        { html: String.raw`
<h3>How a robot senses the world</h3>
<p>Sensors turn something physical into a number your code can use. This robot has:</p>
<ul><li><b>Two light sensors</b> (light-dependent resistors) at the front corners, angled outwards: <code>bot.light("left")</code> and <code>bot.light("right")</code> give a voltage from 0 (dark) to 3.3 V (very bright). Closer, more directly-facing lights read higher.</li>
<li><b>An ultrasonic distance sensor</b> on the nose: <code>bot.distance()</code> gives centimetres to the nearest thing ahead (up to 200). Like a real one, its beam is a cone about 40&deg; wide, shown in red in the 3D view. There are also narrow-beam infrared distance sensors on each side: <code>bot.distance("left")</code> and <code>bot.distance("right")</code>.</li>
<li><b>Two line sensors</b> underneath, either side of the centre: <code>bot.line("left")</code> and <code>bot.line("right")</code> measure how much light bounces back from the floor - about 90 on the pale floor, 10 on black tape.</li>
<li><b>A bump switch</b>: <code>bot.bumped()</code> is <code>True</code> while the front is pressed against something.</li></ul>
<p>Every reading has a little <b>noise</b>, just like real sensors. The chart under the 3D view plots the readings over the run.</p>` },
        { example: String.raw`for i in range(5):
    print("light L/R:", bot.light("left"), bot.light("right"),
          " distance:", bot.distance(), "cm",
          " line L/R:", bot.line("left"), bot.line("right"))
    wait(0.2)`,
          world: { arena: [2.0, 1.4], start: [-0.4, 0, 0], lights: [[0.3, 0.3]], boxes: [[0.6, 0, 0.05, 0.6]], lines: [{ points: [[-0.33, -0.3], [-0.33, 0.3]] }], duration: 2 } },
      ],
      tasks: [
        {
          id: "3.1", title: "Which side is brighter?",
          prompt: String.raw`<p>Read both light sensors, print the readings, and set <code>brighter</code> to <code>"left"</code> or <code>"right"</code> depending on which one reads higher.</p>
<p>It's checked twice: once with the lamp on the left, once on the right.</p>`,
          world: { arena: [1.6, 1.4], start: [-0.3, 0, 0], duration: 2,
                   trials: [{ label: "lamp on the left", lights: [[0.25, 0.35]] }, { label: "lamp on the right", lights: [[0.25, -0.35]] }] },
          starter: String.raw`left = bot.light("left")
right = 0   # read the right sensor

print("left:", left, "right:", right)
brighter = "left"   # decide using an if statement
`,
          hint: String.raw`if left > right: brighter = "left" else: brighter = "right"`,
          solution: String.raw`left = bot.light("left")
right = bot.light("right")

print("left:", left, "right:", right)
if left > right:
    brighter = "left"
else:
    brighter = "right"`,
          check: String.raw`
for r, want in zip(runs, ("left", "right")):
    got = need("brighter", r=r)
    expect(got == want, f"With the {r.label}, brighter was {got!r} - it should be {want!r}. Compare the two readings with an if statement.", r)
`
        },
        {
          id: "3.2", title: "Face the light",
          prompt: String.raw`<p>Spin on the spot until the robot is <b>facing the lamp</b>, then stop. Turn towards whichever sensor is brighter; when the two readings are nearly equal, you're facing it.</p>
<p>Careful: when the lamp is directly <em>behind</em>, the readings are also nearly equal - but both are dim. Only stop when they're equal <b>and</b> bright.</p>`,
          world: { arena: [1.8, 1.8], start: [0, 0, 0], duration: 8,
                   trials: [{ label: "lamp ahead-left", lights: [[0.3, 0.52]] }, { label: "lamp to the right", lights: [[-0.1, -0.6]] }, { label: "lamp directly behind", lights: [[-0.7, 0.03]] }] },
          starter: DRIVE + String.raw`
while True:
    left = bot.light("left")
    right = bot.light("right")
    # stop when facing the light: equal AND bright
    # otherwise spin towards the brighter side
    wait(0.01)
bot.stop()
`,
          hint: String.raw`if abs(left - right) < 0.05 and left + right > 1.5: break. Then: if left > right: drive(-30, 30) else: drive(30, -30)`,
          solution: DRIVE + String.raw`
while True:
    left = bot.light("left")
    right = bot.light("right")
    if abs(left - right) < 0.05 and left + right > 1.5:
        break
    if left > right:
        drive(-30, 30)
    else:
        drive(30, -30)
    wait(0.01)
bot.stop()`,
          check: String.raw`
for r in runs:
    lx, ly = r.world["lights"][0][:2]
    bearing = math.degrees(math.atan2(ly - r.y, lx - r.x))
    err = (bearing - math.degrees(r.sim.th) + 180) % 360 - 180
    expect(r.stopped(), "The robot didn't stop. Break out of the loop (and stop) once it's facing the lamp.", r)
    expect(math.hypot(r.x, r.y) < 0.05, "Spin on the spot - don't drive off.", r)
    expect(abs(err) <= 12, f"The robot stopped {abs(err):.0f} degrees away from facing the lamp. Stop only when the readings are equal AND bright.", r)
`
        },
        {
          id: "3.3", title: "Stop before the wall",
          prompt: String.raw`<p>Drive forwards and stop <b>20 cm</b> (&plusmn;3 cm) from the wall, using the distance sensor. The wall is in a different place each time.</p>`,
          world: { chart: "distance", arena: [3.0, 1.0], start: [-1.0, 0, 0], duration: 15,
                   trials: [{ label: "near wall", boxes: [[-0.275, 0, 0.05, 0.8]] }, { label: "middle wall", boxes: [[0.025, 0, 0.05, 0.8]] }, { label: "far wall", boxes: [[0.425, 0, 0.05, 0.8]] }] },
          starter: DRIVE + String.raw`
drive(50, 50)
while bot.distance() > 100:
    wait(0.01)
bot.stop()
`,
          hint: String.raw`Change 100 to 20.`,
          solution: DRIVE + String.raw`
drive(50, 50)
while bot.distance() > 20:
    wait(0.01)
bot.stop()`,
          check: String.raw`
for r in runs:
    face = r.world["boxes"][0][0] - 0.025
    gap = (face - (r.x + 0.07)) * 100
    expect(r.bumps == 0, "The robot hit the wall!", r)
    expect(r.stopped(), "Stop the robot when it gets close.", r)
    expect(17 <= gap <= 23, f"The robot stopped {gap:.1f} cm from the wall - it should be 20 cm (17 to 23 is fine).", r)
`
        },
        {
          id: "3.4", title: "Stop on the line",
          prompt: String.raw`<p>Drive forwards and stop as soon as <b>either</b> line sensor sees the black line across the floor. The line moves between tests.</p>
<p>Use the readings from the chart to choose a threshold between "floor" and "tape".</p>`,
          world: { arena: [2.4, 1.0], start: [-1.0, 0, 0], duration: 20,
                   trials: [{ label: "close line", lines: [{ points: [[-0.5, -0.35], [-0.5, 0.35]] }] }, { label: "middle line", lines: [{ points: [[-0.1, -0.35], [-0.1, 0.35]] }] }, { label: "far line", lines: [{ points: [[0.4, -0.35], [0.4, 0.35]] }] }] },
          starter: DRIVE + String.raw`
drive(40, 40)
while True:
    # break out of the loop when either sensor is over the tape
    wait(0.01)
bot.stop()
`,
          hint: String.raw`if bot.line("left") < 50 or bot.line("right") < 50: break`,
          solution: DRIVE + String.raw`
drive(40, 40)
while True:
    if bot.line("left") < 50 or bot.line("right") < 50:
        break
    wait(0.01)
bot.stop()`,
          check: String.raw`
for r in runs:
    lx = r.world["lines"][0]["points"][0][0]
    off = (r.x + 0.07 - lx) * 100
    expect(r.stopped(), "Stop the robot when it reaches the line.", r)
    expect(abs(off) <= 3.5, f"The sensors stopped {abs(off):.1f} cm {'past' if off > 0 else 'before'} the line. Stop as soon as a reading drops below your threshold.", r)
`
        },
        {
          id: "3.5", title: "Noisy readings",
          prompt: String.raw`<p>The robot is parked 50 cm from a wall. Take <b>20</b> distance readings (0.05 s apart) into a list called <code>readings</code>, then calculate their <code>average</code> and their <code>spread</code> (largest minus smallest).</p>
<p>This is why robots often smooth their sensor readings by averaging several.</p>`,
          world: { chart: "distance", arena: [1.6, 1.0], start: [-0.4, 0, 0], boxes: [[0.195, 0, 0.05, 0.8]], duration: 3 },
          starter: String.raw`readings = []
for i in range(20):
    # add a reading to the list
    wait(0.05)

average = 0
spread = 0
print(readings)
print("average:", average, "spread:", spread)
`,
          hint: String.raw`readings.append(bot.distance()); average = sum(readings) / len(readings); spread = max(readings) - min(readings)`,
          solution: String.raw`readings = []
for i in range(20):
    readings.append(bot.distance())
    wait(0.05)

average = sum(readings) / len(readings)
spread = max(readings) - min(readings)
print(readings)
print("average:", average, "spread:", spread)`,
          check: String.raw`
rd = need("readings", list)
expect(len(rd) == 20, f"readings should hold 20 readings - it has {len(rd)}.", run)
expect(len(set(rd)) > 1, "All the readings are identical - did you read the sensor inside the loop?", run)
expect(close(need("average"), sum(rd) / len(rd), 0.01), "average should be the mean of the readings.", run)
expect(close(need("spread"), max(rd) - min(rd), 0.01), "spread should be max(readings) - min(readings).", run)
expect(abs(sum(rd) / len(rd) - 50) < 1, "The average should be close to 50 cm.", run)
SUCCESS = "Individual readings wobble by a centimetre or two, but the average is spot on."
`
        },
      ]
    },

    // ====================================================================
    {
      id: "m4",
      title: "Reactive behaviours",
      blurb: "Braitenberg vehicles, bump-and-turn and obstacle avoidance: simple rules, lively behaviour.",
      lesson: [
        { html: String.raw`
<h3>Braitenberg vehicles</h3>
<p>In 1984 Valentino Braitenberg showed that wiring sensors straight to motors can produce behaviour that looks like emotion. With two light sensors and two motors:</p>
<ul><li><b>Fear</b>: each sensor speeds up the motor on its <em>own</em> side. The wheel nearer the light spins faster, so the robot turns <em>away</em> and flees.</li>
<li><b>Aggression</b>: the wires <em>cross</em>. The far wheel spins faster, the robot turns <em>towards</em> the light and charges into it.</li>
<li><b>Love</b>: own-side wiring, but light <em>slows</em> the motor. The robot turns towards the light and gently comes to rest beside it.</li></ul>
<p>No maps, no plans - just a loop that reads sensors and sets motor speeds many times a second. This is a <b>reactive</b> controller. It's exactly what your physical <a href="../../tutorials/openEduBot.html">OpenEduBot</a> does with its light sensors.</p>` },
        { example: DRIVE + String.raw`
# "Curious": crossed wiring, but gently
for i in range(400):
    left = bot.light("left")
    right = bot.light("right")
    drive(10 + 15 * right, 10 + 15 * left)
    wait(0.02)
bot.stop()`,
          world: { arena: [2.4, 2.0], start: [-0.7, -0.3, 0], lights: [[0.5, 0.4]], duration: 9 } },
      ],
      tasks: [
        {
          id: "4.1", title: "Fear",
          prompt: String.raw`<p>Make a <b>fearful</b> robot: each light sensor drives the motor on its <b>own side</b>, so the brighter side's wheel spins faster and the robot turns away. It should end up more than 1 m from the lamp.</p>
<p>Set each wheel speed to <code>40 + 30 &times; reading</code> from the sensor on its own side. (The 40 keeps it moving once the light is behind it - otherwise it would stall in the motors' deadband.)</p>`,
          world: { arena: [3.0, 3.0], start: [-0.5, 0, 0], lights: [[0.25, 0.15]], duration: 12 },
          starter: DRIVE + String.raw`
while True:
    left = bot.light("left")
    right = bot.light("right")
    drive(0, 0)    # wire the sensors to the motors
    wait(0.02)
`,
          hint: String.raw`drive(40 + 30 * left, 40 + 30 * right)`,
          solution: DRIVE + String.raw`
while True:
    left = bot.light("left")
    right = bot.light("right")
    drive(40 + 30 * left, 40 + 30 * right)
    wait(0.02)`,
          check: String.raw`
r = run
light = r.world["lights"][0][:2]
expect(r.path_length() > 0.3, "The robot barely moved - set the wheel speeds from the sensor readings.", r)
expect(r.bumps == 0, "The robot drove into the lamp - that's aggression, not fear! Each sensor should drive the motor on its OWN side.", r)
expect(r.dist_to(light) > 1.0, f"The robot ended {r.dist_to(light):.2f} m from the lamp - a fearful robot should flee more than 1 m away.", r)
`
        },
        {
          id: "4.2", title: "Aggression",
          prompt: String.raw`<p>Now cross the wires: the left sensor drives the <b>right</b> motor and the right sensor drives the <b>left</b> motor. The robot should turn towards the lamp and charge into it, wherever it is.</p>`,
          world: { arena: [3.0, 2.4], start: [-0.8, 0, 0], duration: 12,
                   trials: [{ label: "lamp ahead", lights: [[0.4, 0.05]] }, { label: "lamp up-left", lights: [[0.2, 0.6]] }, { label: "lamp down-right", lights: [[0.3, -0.55]] }] },
          starter: DRIVE + String.raw`
while True:
    left = bot.light("left")
    right = bot.light("right")
    drive(30 * left, 30 * right)    # cross these over
    wait(0.02)
`,
          hint: String.raw`drive(30 * right, 30 * left)`,
          solution: DRIVE + String.raw`
while True:
    left = bot.light("left")
    right = bot.light("right")
    drive(30 * right, 30 * left)
    wait(0.02)`,
          check: String.raw`
for r in runs:
    light = r.world["lights"][0][:2]
    expect(r.min_dist_to(light) < 0.15, f"The robot never reached the lamp (closest: {r.min_dist_to(light):.2f} m). Cross the wiring: left sensor to the right motor.", r)
SUCCESS = "Charge! Swapping two wires turned fear into aggression."
`
        },
        {
          id: "4.3", title: "Love",
          prompt: String.raw`<p>The <b>loving</b> robot approaches the lamp and settles down near it. Use own-side wiring where light <em>slows</em> the wheel: speed = <code>100 - 30 &times; reading</code>.</p>
<p>As it nears the lamp both wheels slow, and once they drop below the motors' deadband it stops. It should stop within 40 cm of the lamp without touching it.</p>`,
          world: { arena: [3.0, 2.4], start: [-0.8, 0, 0], duration: 15,
                   trials: [{ label: "lamp up-right", lights: [[0.4, 0.4]] }, { label: "lamp down-right", lights: [[0.3, -0.5]] }] },
          starter: DRIVE + String.raw`
while True:
    left = bot.light("left")
    right = bot.light("right")
    drive(100, 100)    # light should slow each wheel
    wait(0.02)
`,
          hint: String.raw`drive(100 - 30 * left, 100 - 30 * right)`,
          solution: DRIVE + String.raw`
while True:
    left = bot.light("left")
    right = bot.light("right")
    drive(100 - 30 * left, 100 - 30 * right)
    wait(0.02)`,
          check: String.raw`
for r in runs:
    light = r.world["lights"][0][:2]
    expect(r.bumps == 0, "The robot crashed into the lamp - light should SLOW the wheels down.", r)
    expect(r.dist_to(light) < 0.4, f"The robot ended {r.dist_to(light):.2f} m from the lamp - it should settle within 0.4 m.", r)
    expect(r.speed_at_end() < 0.01, "The robot should come to rest near the lamp.", r)
SUCCESS = "Robot romance. Notice it slows smoothly - the closer it gets, the gentler it goes."
`
        },
        {
          id: "4.4", title: "Robot vacuum",
          prompt: String.raw`<p>Robot vacuum cleaners famously use <b>bump and turn</b>: drive forwards until the bumper hits something, back off, turn a <b>random</b> amount, and carry on. Random turns stop the robot getting stuck repeating the same path.</p>
<p>Clean at least <b>25%</b> of the floor in 60 seconds, without ever getting stuck pushing against a wall. <code>random.uniform(a, b)</code> gives a random number between a and b.</p>`,
          world: { chart: "motors", arena: [1.4, 1.4], start: [0, 0, 30], duration: 60, cylinders: [[-0.3, 0.3, 0.06], [0.35, -0.25, 0.06]] },
          starter: DRIVE + TURN + String.raw`
import random

while True:
    drive(60, 60)
    if bot.bumped():
        pass    # back off, then turn a random amount
    wait(0.02)
`,
          hint: String.raw`drive(-50, -50); wait(0.4); turn(random.uniform(90, 180))`,
          solution: DRIVE + TURN + String.raw`
import random

while True:
    drive(60, 60)
    if bot.bumped():
        drive(-50, -50)
        wait(0.4)
        turn(random.uniform(90, 180))
    wait(0.02)`,
          check: String.raw`
r = run
stuck = 0
longest = 0
for f in r.frames:
    stuck = stuck + 1 if f[15] else 0
    longest = max(longest, stuck)
expect(r.bumps > 0, "Drive forwards until the bump switch is pressed.", r)
expect(longest * 0.05 < 1.5, "The robot got stuck pushing against something. When bot.bumped() is True, reverse and turn.", r)
hit = set()
for f in r.frames:
    for i in range(14):
        for j in range(14):
            if math.hypot(f[1] - (-0.65 + 0.1 * i), f[2] - (-0.65 + 0.1 * j)) < 0.09:
                hit.add((i, j))
cov = len(hit) / 196 * 100
expect(cov >= 25, f"The robot cleaned {cov:.0f}% of the floor - aim for 25%. Use random turns so it explores new areas.", r)
SUCCESS = f"{cov:.0f}% of the floor cleaned. Simple, cheap - and it really is how early robot vacuums worked."
`
        },
        {
          id: "4.5", title: "Obstacle avoidance",
          prompt: String.raw`<p>Cross the room to the far side (the zone on the right) <b>without crashing into anything</b> - brushing past is OK, but the bump switch mustn't be pressed. Use the distance sensor:</p>
<ul><li>When something is close ahead, <b>turn away</b> until the way looks clear - then turn a little <em>extra</em> (your robot is wider than the sensor's beam) and drive forwards for a moment to get past it.</li>
<li>Otherwise, drive forwards while steering back towards heading 0 (straight across the room) with <code>bot.heading()</code>.</li></ul>`,
          world: { chart: "distance", arena: [3.0, 1.6], start: [-1.2, 0, 0], duration: 40, zones: [[1.15, 0, 0.25]],
                   cylinders: [[-0.5, 0.05, 0.1], [0.15, -0.15, 0.1], [0.7, 0.3, 0.1]] },
          starter: DRIVE + String.raw`
while True:
    if bot.distance() < 30:
        # 1. turn away until bot.distance() > 60
        # 2. keep turning a little longer (e.g. 0.25 s)
        # 3. drive forwards for about 1.5 s to get past
        pass
    else:
        h = bot.heading()
        drive(60, 60)      # steer back towards heading 0
    wait(0.02)
`,
          hint: String.raw`while bot.distance() < 60: (drive(-40, 40) if bot.heading() > 0 else drive(40, -40)); wait(0.02). Then wait(0.25); drive(60, 60); wait(1.5). To steer back: drive(60 + 0.5 * h, 60 - 0.5 * h).`,
          solution: DRIVE + String.raw`
while True:
    if bot.distance() < 30:
        while bot.distance() < 60:
            if bot.heading() > 0:
                drive(-40, 40)      # keep turning the way we're already pointing
            else:
                drive(40, -40)
            wait(0.02)
        wait(0.25)                  # a little extra turn: the robot is wider than the beam
        drive(60, 60)
        wait(1.5)                   # get past the obstacle
    else:
        h = bot.heading()           # 0 = straight across the room
        drive(60 + 0.5 * h, 60 - 0.5 * h)
    wait(0.02)`,
          check: String.raw`
r = run
t = next((f[0] for f in r.frames if f[1] > 0.9), None)
crashes = [b for b in r.bump_times if t is None or b <= t]
expect(not crashes, f"The robot crashed into something at {crashes[0] if crashes else 0:.1f} s. Turn a little further before driving on.", r)
expect(t is not None, "The robot didn't reach the far side. Make sure it steers back towards heading 0 after avoiding things.", r)
SUCCESS = f"Across the room in {t:.0f} seconds without a crash."
`
        },
      ]
    },

    // ====================================================================
    {
      id: "m5",
      title: "Feedback control",
      blurb: "Bang-bang and proportional control: line following, stopping smoothly, wall following.",
      lesson: [
        { html: String.raw`
<h3>Error, and what to do about it</h3>
<p>Feedback control starts by measuring an <b>error</b>: how far you are from where you want to be. Then you act to shrink it.</p>
<ul><li><b>Bang-bang control</b> only looks at the <em>sign</em> of the error: too far left - turn right, full stop. Simple, but jerky.</li>
<li><b>Proportional (P) control</b> acts in proportion to the <em>size</em> of the error: <code>correction = k &times; error</code>. Small errors get gentle nudges, big errors get big corrections. The <b>gain</b> <code>k</code> sets how aggressive it is - too low and it's sluggish, too high and it wobbles.</li></ul>
<p>Add an integral and a derivative term and you get the famous <b>PID</b> controller - but P control alone goes a long way.</p>` },
        { example: DRIVE + String.raw`
# P control of heading: hold a 45 degree course
target = 45
for i in range(300):
    error = target - bot.heading()
    k = 1.5
    drive(50 - k * error, 50 + k * error)
    wait(0.02)
bot.stop()
print("Final heading:", bot.heading())`,
          world: { arena: [2.4, 2.0], start: [-0.8, -0.6, 0], duration: 7 } },
      ],
      tasks: [
        {
          id: "5.1", title: "Bang-bang line following",
          prompt: String.raw`<p>Follow the black track all the way round (anticlockwise) through each checkpoint and back to the start. The two line sensors straddle the line: if the <b>left</b> one sees tape, the line is drifting left, so turn left - and vice versa.</p>`,
          world: { arena: [2.0, 1.2], start: [-0.25, -0.35, 0], duration: 45, lines: [{ points: TRACK, closed: true }],
                   zones: [[0.85, 0, 0.08], [0, 0.35, 0.08], [-0.85, 0, 0.08]] },
          starter: DRIVE + String.raw`
while True:
    left = bot.line("left")
    right = bot.line("right")
    if left < 30:
        pass        # line is to the left
    elif right < 30:
        pass        # line is to the right
    else:
        drive(50, 50)
    wait(0.01)
`,
          hint: String.raw`Line to the left: drive(10, 60). Line to the right: drive(60, 10).`,
          solution: DRIVE + String.raw`
while True:
    left = bot.line("left")
    right = bot.line("right")
    if left < 30:
        drive(10, 60)
    elif right < 30:
        drive(60, 10)
    else:
        drive(50, 50)
    wait(0.01)`,
          check: String.raw`
r = run
cps = [(0.85, 0), (0, 0.35), (-0.85, 0), (-0.25, -0.35)]
n = r.visited_in_order(cps, 0.1)
offs = r.line_offsets(0)
expect(max(offs) < 0.08, "The robot lost the line. Turn more sharply when one sensor sees the tape.", r)
expect(n == 4, f"The robot passed {n} of the 4 checkpoints in order - it needs to complete a whole lap.", r)
`
        },
        {
          id: "5.2", title: "Proportional line following",
          prompt: String.raw`<p>Bang-bang works, but it's jerky. Use <b>proportional</b> control instead: <code>error = left - right</code> (zero when centred) and set the wheels to <code>base &plusmn; k &times; error</code>.</p>
<p>To pass, complete a lap in <b>under 17 seconds</b> with <b>smooth steering</b>: the difference between the wheel speeds mustn't keep jumping around (watch the motor traces in the chart). Tune <code>base</code> and <code>k</code> - too small a gain and the robot loses the line on the bends; too big and it wobbles.</p>`,
          world: { arena: [2.0, 1.2], start: [-0.25, -0.35, 0], duration: 20, lines: [{ points: TRACK, closed: true }],
                   zones: [[0.85, 0, 0.08], [0, 0.35, 0.08], [-0.85, 0, 0.08]] },
          starter: DRIVE + String.raw`
base = 50
k = 0.2

while True:
    error = bot.line("left") - bot.line("right")
    drive(base, base)       # add the correction
    wait(0.01)
`,
          hint: String.raw`If the line is to the left, the left sensor is darker (smaller), so error is negative and you want to turn left: drive(base + k * error, base - k * error). Try base 90 and k 0.6.`,
          solution: DRIVE + String.raw`
base = 90
k = 0.6

while True:
    error = bot.line("left") - bot.line("right")
    drive(base + k * error, base - k * error)
    wait(0.01)`,
          check: String.raw`
r = run
cps = [(0.85, 0), (0, 0.35), (-0.85, 0), (-0.25, -0.35)]
expect(max(r.line_offsets(0)) < 0.08, "The robot lost the line. Check the sign of your correction, then tune k.", r)
expect(r.visited_in_order(cps, 0.1) == 4, "Complete a whole lap.", r)
i, lap = 0, None
for f in r.frames:
    if i < 4 and math.hypot(f[1] - cps[i][0], f[2] - cps[i][1]) <= 0.1:
        i += 1
        if i == 4:
            lap = f[0]
            break
fr = [f for f in r.frames if f[0] <= lap]
jumps = sum(1 for a, b in zip(fr, fr[1:]) if abs((b[6] - b[7]) - (a[6] - a[7])) > 0.25)
jerk = jumps / len(fr) * 100
expect(jerk < 5, f"The steering jumped sharply {jumps} times ({jerk:.0f}% of the lap). Bang-bang control, or too high a gain, makes it jerky - use base +/- k * error with a moderate k.", r)
expect(lap < 17, f"The lap took {lap:.1f} s - get it under 17 s. Raise base (and k, so it can still hold the line on the bends).", r)
SUCCESS = f"Lap in {lap:.1f} s with smooth steering. Smooth control means less wheel slip, less wear and more predictable robots."
`
        },
        {
          id: "5.3", title: "Stop smoothly",
          prompt: String.raw`<p>Approach the wall and stop at exactly <b>30 cm</b> (&plusmn;2), arriving within 8 seconds and <b>never closer than 27 cm</b> (no overshoot). Make the speed proportional to the error, <code>distance - 30</code>.</p>
<p>Watch out: as the error shrinks, the speed drops below the deadband and the robot stalls short of the target. Add a minimum speed to fix it.</p>`,
          world: { chart: "distance", arena: [3.0, 1.0], start: [-1.0, 0, 0], duration: 12,
                   trials: [{ label: "near wall", boxes: [[-0.075, 0, 0.05, 0.8]] }, { label: "far wall", boxes: [[0.625, 0, 0.05, 0.8]] }] },
          starter: DRIVE + String.raw`
k = 1
while True:
    error = bot.distance() - 30
    if error <= 0:
        break
    speed = k * error
    drive(speed, speed)
    wait(0.02)
bot.stop()
`,
          hint: String.raw`speed = min(80, 18 + 2 * error) - fast when far, but never below the deadband.`,
          solution: DRIVE + String.raw`
k = 2
while True:
    error = bot.distance() - 30
    if error <= 0.5:
        break
    speed = min(80, 18 + k * error)
    drive(speed, speed)
    wait(0.02)
bot.stop()`,
          check: String.raw`
for r in runs:
    face = r.world["boxes"][0][0] - 0.025
    gaps = [(face - (f[1] + 0.07 * math.cos(f[3]))) * 100 for f in r.frames]
    final = gaps[-1]
    expect(r.stopped(), "Stop the robot at the end.", r)
    expect(min(gaps) >= 27, f"The robot got to {min(gaps):.1f} cm from the wall - it overshot. Slow down as the error gets small.", r)
    expect(abs(final - 30) <= 2, f"The robot stopped {final:.1f} cm from the wall, not 30. If it stalls short, add a minimum speed.", r)
    arrive = next(f[0] for f, g in zip(r.frames, gaps) if g <= 32)
    expect(arrive <= 8, f"It took {arrive:.1f} s to arrive - speed up when the error is large.", r)
`
        },
        {
          id: "5.4", title: "Wall following (PD control)",
          prompt: String.raw`<p>Drive along the room keeping <b>15 cm</b> from the wall on your right, using <code>bot.distance("right")</code>, and reach the zone at the far end. Something sticks out from the wall halfway along - follow round it without touching it.</p>
<p>P control alone fails here: try <code>kd = 0</code> and watch the robot swing into the wall. The distance only tells you <em>where</em> you are, not which way you're <em>heading</em>. The fix is a <b>derivative</b> term: how fast the distance is changing. If it's shrinking fast, you're angled towards the wall, so steer away before you get there. That's <b>PD control</b>:</p>
<p><code>turn = kp &times; error + kd &times; change</code></p>
<p>Tune <code>kp</code> and <code>kd</code> until the robot averages within 6 cm of the target.</p>`,
          world: { chart: "distance", arena: [2.6, 1.2], start: [-1.1, -0.35, 0], duration: 18, zones: [[1.05, -0.35, 0.12]], side_beams: true,
                   boxes: [[0.05, -0.54, 0.4, 0.08]] },
          starter: DRIVE + String.raw`
target = 15
kp = 1
kd = 0          # the derivative gain

previous = bot.distance("right") - target
while bot.time() < 14:
    error = bot.distance("right") - target
    change = (error - previous) / 0.05     # cm per second
    previous = error
    turn = kp * error + kd * change
    turn = max(-25, min(25, turn))
    drive(60 + turn, 60 - turn)
    wait(0.05)
bot.stop()
`,
          hint: String.raw`Keep kp around 1 and raise kd: try kd = 3.`,
          solution: DRIVE + String.raw`
target = 15
kp = 1
kd = 3

previous = bot.distance("right") - target
while bot.time() < 14:
    error = bot.distance("right") - target
    change = (error - previous) / 0.05
    previous = error
    turn = kp * error + kd * change
    turn = max(-25, min(25, turn))
    drive(60 + turn, 60 - turn)
    wait(0.05)
bot.stop()`,
          check: String.raw`
r = run
expect(r.bumps == 0 and r.min_clearance() > 0, "The robot touched the wall or the obstacle. Add (or raise) the derivative gain kd.", r)
expect(r.reached((1.05, -0.35), 0.15), "The robot didn't reach the zone at the far end.", r)
ds = [f[12] for f in r.frames if f[0] > 1.5 and f[1] < 1.0]
err = sum(abs(d - 15) for d in ds) / len(ds)
expect(err < 6, f"Average distance error was {err:.1f} cm - get it below 6. Tune kp and kd.", r)
SUCCESS = f"Average error {err:.1f} cm. You've built a PD controller - add an integral term and you have PID, the most widely used controller in engineering."
`
        },
      ]
    },

    // ====================================================================
    {
      id: "m6",
      title: "Behaviours and state machines",
      blurb: "Combine sensing and control into robots that carry out multi-step tasks.",
      lesson: [
        { html: String.raw`
<h3>State machines</h3>
<p>Real tasks have stages: search for something, go to it, do a job, come back. A <b>state machine</b> organises this: the robot is always in one <em>state</em>, each state has its own behaviour, and events (a sensor reading crossing a threshold, a timer) cause <em>transitions</em> to another state.</p>
<p>In Python a state is often just a string variable, and the main loop is a chain of <code>if state == ...</code> checks. Your <code>drive()</code>, <code>turn()</code> and <code>drive_cm()</code> helpers are provided.</p>` },
        { example: DRIVE + String.raw`
state = "FORWARD"
while bot.time() < 8:
    if state == "FORWARD":
        drive(60, 60)
        if bot.distance() < 25:
            state = "TURN"
            print(bot.time(), "-> TURN")
    elif state == "TURN":
        drive(40, -40)
        if bot.distance() > 60:
            state = "FORWARD"
            print(bot.time(), "-> FORWARD")
    wait(0.02)
bot.stop()`,
          world: { arena: [1.6, 1.6], start: [0, 0, 20], duration: 9 } },
      ],
      tasks: [
        {
          id: "6.1", title: "Patrol",
          prompt: String.raw`<p>Patrol the corridor: drive until the wall is 20 cm away, turn round (180&deg;), drive back, and so on. Complete <b>3 full there-and-back laps</b> (6 lengths), counting them with a variable, then stop.</p>`,
          world: { chart: "distance", arena: [2.0, 0.6], start: [-0.6, 0, 0], duration: 90 },
          starter: DRIVE + TURN + String.raw`
lengths = 0
while lengths < 6:
    drive(60, 60)
    # when the wall is close: stop, turn round, and count a length
    wait(0.02)
bot.stop()
print("Patrol complete:", lengths, "lengths")
`,
          hint: String.raw`if bot.distance() < 20: bot.stop(); turn(180); lengths += 1`,
          solution: DRIVE + TURN + String.raw`
lengths = 0
while lengths < 6:
    drive(60, 60)
    if bot.distance() < 20:
        bot.stop()
        turn(180)
        lengths += 1
    wait(0.02)
bot.stop()
print("Patrol complete:", lengths, "lengths")`,
          check: String.raw`
r = run
pts = [(0.62, 0), (-0.62, 0)] * 3
n = r.visited_in_order(pts, 0.12)
expect(r.bumps == 0 and r.min_clearance() > 0, "The robot touched a wall.", r)
expect(n == 6, f"The robot completed {n} of the 6 lengths.", r)
expect(r.stopped(), "Stop after the 6th length.", r)
`
        },
        {
          id: "6.2", title: "Seek the light",
          prompt: String.raw`<p>Somewhere in the room is a lamp. Write a state machine that:</p>
<ol><li><b>SEARCH</b> - spins until it's facing the lamp (equal and bright readings, like task 3.2)</li>
<li><b>APPROACH</b> - drives towards it, steering with the difference between the sensors</li>
<li><b>DONE</b> - stops when the lamp is close (bright readings), within 35 cm and without touching it</li></ol>`,
          world: { arena: [3.0, 2.4], start: [0, 0, 0], duration: 25,
                   trials: [{ label: "lamp behind", lights: [[-0.9, 0.3]] }, { label: "lamp far right", lights: [[0.8, -0.8]] }, { label: "lamp ahead-left", lights: [[1.0, 0.6]] }] },
          starter: DRIVE + String.raw`
state = "SEARCH"
while state != "DONE":
    left = bot.light("left")
    right = bot.light("right")
    if state == "SEARCH":
        drive(-30, 30)
        # switch to APPROACH when facing the lamp
    elif state == "APPROACH":
        drive(50, 50)
        # steer towards the brighter side; switch to DONE when close
    wait(0.01)
bot.stop()
`,
          hint: String.raw`SEARCH -> APPROACH when abs(left - right) < 0.1 and left + right > 0.9. In APPROACH: drive(50 - 60 * (left - right), 50 + 60 * (left - right)), and DONE when left + right > 5.6.`,
          solution: DRIVE + String.raw`
state = "SEARCH"
while state != "DONE":
    left = bot.light("left")
    right = bot.light("right")
    if state == "SEARCH":
        drive(-30, 30)
        if abs(left - right) < 0.1 and left + right > 0.9:
            state = "APPROACH"
    elif state == "APPROACH":
        steer = 60 * (left - right)
        drive(50 - steer, 50 + steer)
        if left + right > 5.6:
            state = "DONE"
    wait(0.01)
bot.stop()`,
          check: String.raw`
for r in runs:
    light = r.world["lights"][0][:2]
    expect(r.bumps == 0, "The robot crashed into the lamp - stop before you reach it.", r)
    expect(r.stopped(), "The robot should stop near the lamp.", r)
    expect(r.dist_to(light) < 0.35, f"The robot stopped {r.dist_to(light):.2f} m from the lamp - get within 0.35 m.", r)
`
        },
      ]
    },

    // ====================================================================
    {
      id: "m7",
      title: "Capstone challenges",
      blurb: "Solve a maze and run a multi-stage rescue mission with everything you've learned.",
      lesson: [
        { html: String.raw`
<p>Two final challenges that combine everything: precise motion with encoders and gyro, sensing walls, lines and light, feedback control and state machines. They're harder - plan before you code, test one stage at a time, and use the playback, chart and print statements to see what your robot was thinking.</p>
<h3>Solving mazes: the right-hand rule</h3>
<p>Keep your right hand on the wall and you'll eventually find the exit of any maze whose walls are all connected. For a robot moving cell by cell: <b>if there's no wall on the right, turn right and move; else if the way ahead is clear, move forwards; otherwise turn left</b> (and check again).</p>` },
      ],
      tasks: [
        {
          id: "7.1", title: "Maze runner",
          prompt: String.raw`<p>Escape the maze! It's made of 50 cm square cells; the robot starts in the middle of the bottom-left cell, and the exit is the top-right cell. Use the right-hand rule, moving one cell at a time with <code>drive_cm(50)</code> and turning with <code>turn(-90)</code> / <code>turn(90)</code>. Check for walls with <code>bot.distance("right")</code> and <code>bot.distance()</code> - an open side reads well over 30 cm.</p>`,
          world: { chart: "distance", arena: [2.0, 1.5], start: [-0.75, -0.5, 0], duration: 120, zones: [[0.75, 0.5, 0.15]], boxes: MAZE, side_beams: true },
          starter: DRIVE + TURN + DRIVE_CM + String.raw`

def at_exit():
    # the exit is the top-right cell; heading/encoders could track this, but
    # here we simply use the time limit
    return False


for step in range(30):
    right_open = bot.distance("right") > 30
    front_open = bot.distance() > 30
    # right-hand rule goes here
    wait(0.1)
bot.stop()
`,
          hint: String.raw`if right_open: turn(-90); drive_cm(50)  elif front_open: drive_cm(50)  else: turn(90)`,
          solution: DRIVE + TURN + DRIVE_CM + String.raw`

for step in range(30):
    right_open = bot.distance("right") > 30
    front_open = bot.distance() > 30
    if right_open:
        turn(-90)
        drive_cm(50)
    elif front_open:
        drive_cm(50)
    else:
        turn(90)
    wait(0.1)
bot.stop()`,
          check: String.raw`
r = run
t = r.time_reached((0.75, 0.5), 0.15)
expect(r.bumps == 0, "The robot bumped into a wall. Make sure each move is one 50 cm cell and turns are accurate.", r)
expect(t is not None, "The robot never reached the exit cell (top right). Follow the right-hand rule: right if open, else forwards if open, else turn left.", r)
SUCCESS = f"Out in {t:.0f} seconds!"
`
        },
        {
          id: "7.2", title: "Rescue mission",
          prompt: String.raw`<p>The final mission, in three stages:</p>
<ol><li><b>FOLLOW</b> the black line from the start until it ends (both sensors see floor for a moment)</li>
<li><b>SEARCH</b> for the beacon lamp somewhere beyond</li>
<li><b>APPROACH</b> and stop within 35 cm of it, without hitting anything</li></ol>
<p>Reuse your line-following and light-seeking code inside one state machine.</p>`,
          world: { arena: [3.0, 2.2], start: [-1.2, -0.7, 0], duration: 50, cylinders: [[0.65, -0.1, 0.1]],
                   lines: [{ points: [[-1.25, -0.7], [-0.6, -0.7], [-0.4, -0.65], [-0.25, -0.5], [-0.15, -0.3], [-0.1, -0.1], [-0.1, 0.15]] }],
                   trials: [{ label: "beacon top-right", lights: [[0.9, 0.7]] }, { label: "beacon right", lights: [[1.0, -0.6]] }] },
          starter: DRIVE + TURN + String.raw`
state = "FOLLOW"
off_line_since = None

while state != "DONE":
    if state == "FOLLOW":
        left, right = bot.line("left"), bot.line("right")
        # proportional line following...
        # ...and if both sensors see floor for 0.3 s, switch to SEARCH
    elif state == "SEARCH":
        pass
    elif state == "APPROACH":
        pass
    wait(0.01)
bot.stop()
`,
          hint: String.raw`FOLLOW: drive(40 + 0.4*(left-right), 40 - 0.4*(left-right)); if left > 70 and right > 70 for 0.3 s -> stop and SEARCH. SEARCH/APPROACH: as in task 6.2.`,
          solution: DRIVE + TURN + String.raw`
state = "FOLLOW"
off_line_since = None

while state != "DONE":
    if state == "FOLLOW":
        left, right = bot.line("left"), bot.line("right")
        error = left - right
        drive(40 + 0.4 * error, 40 - 0.4 * error)
        if left > 70 and right > 70:
            if off_line_since is None:
                off_line_since = bot.time()
            elif bot.time() - off_line_since > 0.3:
                bot.stop()
                state = "SEARCH"
        else:
            off_line_since = None
    elif state == "SEARCH":
        left, right = bot.light("left"), bot.light("right")
        drive(-30, 30)
        if abs(left - right) < 0.1 and left + right > 0.9:
            state = "APPROACH"
    elif state == "APPROACH":
        left, right = bot.light("left"), bot.light("right")
        steer = 60 * (left - right)
        drive(50 - steer, 50 + steer)
        if left + right > 5.6:
            state = "DONE"
    wait(0.01)
bot.stop()`,
          check: String.raw`
for r in runs:
    light = r.world["lights"][0][:2]
    expect(r.reached((-0.1, 0.1), 0.12), "Follow the line all the way to its end first.", r)
    expect(r.bumps == 0 and r.min_clearance() > 0, "The robot hit something.", r)
    expect(r.stopped(), "Stop at the beacon.", r)
    expect(r.dist_to(light) < 0.35, f"The robot stopped {r.dist_to(light):.2f} m from the beacon - get within 0.35 m.", r)
SUCCESS = "Mission accomplished! You've built a robot that follows, searches, approaches and stops - all on its own."
`
        },
      ]
    },
    ]
  };
})();
