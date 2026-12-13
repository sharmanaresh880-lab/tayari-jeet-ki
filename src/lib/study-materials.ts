export type StudyMaterial = {
  id: string;
  subject: string;
  type: string;
  title: string;
  author: string;
  pages: number;
  tags: string[];
  content: string;
  description?: string;
  originalFile?: { url: string; filename: string };
  previewUrl?: string;
  sections?: { title: string; content: string; imageUrl?: string }[];
};

type Lesson = { subject: string; tags: string[]; overview: string; points: string[]; example: string; question: string; answer: string };

const lessons: Lesson[] = [
  {
    subject: "Advanced PLC Programming", tags: ["Ladder Logic", "Timers", "Interlocks"],
    overview: "A PLC repeatedly reads inputs, executes its program and updates outputs. Advanced programs divide machine behavior into reusable functions and explicit operating states.",
    points: ["Use a state sequence such as Idle → Clamp → Process → Release. Define entry conditions, completion conditions and timeouts for each state.", "A TON on-delay timer becomes done after its input remains true for the preset duration. Reset behavior depends on the timer instruction and PLC platform.", "Use rising-edge detection for events that must occur once, such as counting a part. A continuously true input must not count every scan.", "Separate manual and automatic modes; retain safety conditions in both. A standard PLC is not a substitute for a certified safety controller.", "Document tag names, alarm causes and recovery actions. Test loss of sensors, power interruption and restart behavior before commissioning."],
    example: "A conveyor starts only when Auto mode, guard-safe status and motor-ready status are true. If a part sensor does not activate within the expected travel time, stop the sequence and raise a timeout alarm.",
    question: "Why use edge detection for a part counter?", answer: "It counts one transition rather than incrementing on every scan while the sensor stays active."
  },
  {
    subject: "CNC Machine Operations", tags: ["G-code", "Offsets", "Machining"],
    overview: "Computer numerical control directs machine movement using a program, coordinate systems and tool data. Safe operation requires correct setup as well as correct code.",
    points: ["Machine coordinates describe the machine reference; work offsets such as G54 locate the part origin. Tool length offsets compensate for tool geometry.", "Common codes include G00 rapid positioning, G01 linear feed and G02/G03 circular interpolation. Check the controller manual because conventions vary.", "Cutting speed, feed per tooth and depth of cut depend on tool material, work material and machine rigidity.", "Spindle speed n = 1000 × cutting speed / (π × tool diameter) when speed is in m/min and diameter in mm.", "Verify clamping, tool clearance and offsets; use simulation and approved dry-run procedures. Never bypass guarding or reach into a moving machine."],
    example: "For a 10 mm cutter at 100 m/min, n is approximately 3,183 rpm. The final setting must respect the tool manufacturer's recommendation and machine limits.",
    question: "What does a work offset do?", answer: "It defines the position of the part coordinate origin relative to the machine coordinate system."
  },
  {
    subject: "Six Sigma Green Belt", tags: ["DMAIC", "Variation", "Capability"],
    overview: "Six Sigma improves process performance by understanding customer requirements, measuring variation and addressing verified causes of defects.",
    points: ["DMAIC means Define, Measure, Analyze, Improve and Control. Define the problem and scope before choosing a solution.", "Validate the measurement system before analyzing process data; poor repeatability can hide the real variation.", "Distinguish common-cause variation from special-cause variation using appropriate control charts.", "Cp = (USL − LSL) / (6σ). Cpk also accounts for the process mean's distance from each specification limit.", "Capability indices require a stable process and appropriate distribution assumptions. Specification limits are not control limits."],
    example: "With limits 9.5 and 10.5 mm and σ = 0.1 mm, Cp = 1.67. If the mean is 10.2 mm, Cpk = min(0.3, 0.7) / 0.3 = 1.0.",
    question: "Why can Cpk be lower than Cp?", answer: "Cpk accounts for an off-center process mean, while Cp only compares spread with specification width."
  },
  {
    subject: "Industrial IoT", tags: ["MQTT", "Edge", "Connectivity"],
    overview: "Industrial IoT connects machines and sensors to software for monitoring, analysis and operational decisions. Reliable data and security matter more than collecting every available signal.",
    points: ["An architecture commonly includes sensors, PLCs, an edge gateway, messaging services and a historian or dashboard.", "MQTT uses publish/subscribe messaging. OPC UA provides structured industrial data exchange; they serve different needs.", "Record timestamps, units and quality flags alongside values. Decide sampling rates based on the physical process.", "Edge processing can filter noise, aggregate readings and buffer data during network outages.", "Segment operational networks, use least-privilege access and secure credentials. Do not expose machine controllers directly to the internet."],
    example: "A motor gateway summarizes vibration readings locally and sends a periodic health indicator. During an outage it buffers timestamped data for later delivery.",
    question: "Why include a quality flag with a temperature value?", answer: "It distinguishes a trustworthy reading from a stale, disconnected or invalid sensor value."
  },
  {
    subject: "Process Control Systems", tags: ["PID", "Feedback", "Setpoint"],
    overview: "Feedback control compares a measured process variable with a setpoint and adjusts an actuator to reduce error.",
    points: ["Identify setpoint, process variable, controller output and disturbances before tuning a loop.", "Proportional action responds to current error; integral action accumulates error; derivative action responds to its rate of change.", "Too much gain can cause oscillation. Integral windup occurs when the output saturates while the integral term keeps accumulating.", "Use anti-windup, output limits and suitable filtering. Derivative action is sensitive to measurement noise.", "Check sensor calibration and valve behavior before blaming tuning. Tune only under approved operating conditions."],
    example: "A tank temperature controller increases heater output when temperature falls below target. A sudden inflow of cold liquid is a disturbance the loop must reject.",
    question: "Which action helps remove steady-state offset?", answer: "Integral action can remove steady-state error when the loop is stable and the actuator has sufficient authority."
  },
  {
    subject: "Hydraulics & Pneumatics", tags: ["Pressure", "Valves", "Cylinders"],
    overview: "Hydraulic systems transmit power through liquid; pneumatic systems use compressed gas. Pressure develops force while flow largely determines actuator speed.",
    points: ["Ideal cylinder force F = pressure × piston area. Account for friction, losses and rod-side area in practical calculations.", "Directional valves choose motion direction; flow controls adjust speed; pressure relief valves limit pressure.", "Hydraulics suit high-force applications. Pneumatics often suit fast, lighter-duty operations, but compressed air is compressible.", "Keep hydraulic fluid clean and use the specified grade. Inspect air leaks and condition compressed air appropriately.", "Isolate supplies and release stored pressure before servicing. Never check high-pressure leaks with a hand; injection injuries require immediate medical attention."],
    example: "At 5 MPa with a piston area of 0.002 m², ideal extension force is 10,000 N. Actual useful force is lower due to losses.",
    question: "Does raising flow necessarily raise cylinder force?", answer: "No. Force depends primarily on pressure and effective area; flow primarily affects motion speed."
  },
  {
    subject: "Quality Control Tools", tags: ["Pareto", "Fishbone", "Control Charts"],
    overview: "Quality tools organize evidence so teams can identify patterns, investigate causes and monitor improvement.",
    points: ["A check sheet collects observations consistently; a histogram displays the distribution of numerical data.", "A Pareto chart ranks categories by frequency or impact to focus improvement effort.", "A fishbone diagram organizes possible causes under categories such as people, method, machine, material, measurement and environment.", "A scatter plot explores relationships but does not prove causation.", "A control chart tracks process behavior over time. Select the chart based on data type and subgroup structure."],
    example: "A defect check sheet records scratches, burrs and dimensional errors by shift. A Pareto chart identifies which category contributes most rejects; investigation then verifies its causes.",
    question: "Does a fishbone diagram establish the root cause?", answer: "No. It generates candidate causes that must be verified with observations, measurements or experiments."
  },
  {
    subject: "Electrical Maintenance", tags: ["Motors", "Protection", "Isolation"],
    overview: "Electrical maintenance preserves safe, reliable equipment through inspection, testing and controlled repair by qualified personnel.",
    points: ["Review drawings and equipment ratings before work. Understand the supply, protection devices and control circuit.", "Follow site lockout/tagout procedures, isolate all sources and have qualified personnel verify absence of voltage using approved methods.", "Inspect for overheating, damaged insulation, loose connections and contamination under appropriate safe conditions.", "Motor overload protection addresses sustained overcurrent; short-circuit protection addresses fault currents. They are not interchangeable.", "Trend current, temperature and insulation-test results using manufacturer guidance. Never apply insulation-test voltage to sensitive electronics without approved isolation."],
    example: "Repeated motor trips may result from mechanical overload, phase imbalance or a cooling problem. Record operating conditions and investigate the cause rather than repeatedly resetting protection.",
    question: "Why is switching off alone insufficient before repair?", answer: "Other sources or stored energy may remain; controlled isolation and verification are required."
  },
  {
    subject: "Mechanical Design Basics", tags: ["Stress", "Tolerances", "Materials"],
    overview: "Mechanical design translates functional requirements into parts and assemblies that carry loads, fit together and can be manufactured reliably.",
    points: ["Define loads, motion, environment, service life and constraints before choosing geometry.", "Normal stress σ = F/A for a simple axial load; this does not cover bending, stress concentrations or complex loading.", "Select materials for strength, stiffness, fatigue, corrosion resistance and manufacturing compatibility.", "Tolerances control allowable variation; unnecessarily tight tolerances increase cost. Consider the whole assembly tolerance stack.", "Use an appropriate factor of safety and verify assumptions. Fatigue can cause failure under repeated loads below static strength."],
    example: "A 2,000 N axial load on a 100 mm² section gives nominal stress of 20 N/mm², or 20 MPa. Check local stress concentrations and the actual load case separately.",
    question: "How does stiffness differ from strength?", answer: "Stiffness describes resistance to deformation; strength describes resistance to yielding or failure."
  },
  {
    subject: "Advanced Welding Techniques", tags: ["GTAW", "GMAW", "WPS"],
    overview: "A welding process must produce the required joint properties consistently while controlling heat input, contamination and safety hazards.",
    points: ["GTAW uses a non-consumable tungsten electrode; GMAW uses continuously fed consumable wire and shielding gas.", "A welding procedure specification defines approved process parameters, materials, joint preparation and other requirements.", "Clean surfaces and correct shielding reduce contamination. Moisture and unsuitable consumables can contribute to hydrogen-related cracking.", "Travel speed, current and voltage affect heat input and weld shape. Apply the qualified procedure rather than general settings.", "Inspect for defects such as porosity, lack of fusion and cracks using the specified acceptance criteria and inspection method. Use suitable ventilation, PPE and hot-work controls."],
    example: "When porosity appears, investigate shielding gas delivery, drafts, surface contamination and consumable condition before changing current arbitrarily.",
    question: "What is the purpose of a WPS?", answer: "It specifies controlled welding conditions intended to produce a joint meeting the applicable requirements."
  },
  {
    subject: "Supply Chain in Manufacturing", tags: ["Inventory", "Lead Time", "Suppliers"],
    overview: "The manufacturing supply chain coordinates suppliers, production, inventory and distribution so customer demand can be met reliably.",
    points: ["Lead time includes processing, queues, transport and administrative delays, not just machine time.", "Reorder point equals expected demand during replenishment lead time plus safety stock.", "Safety stock depends on variability and service targets; excess stock ties up cash and can hide process problems.", "Evaluate suppliers on quality, delivery, capacity and total cost, not unit price alone.", "The bullwhip effect amplifies demand variation upstream. Share reliable demand information and avoid unnecessary order batching."],
    example: "Demand of 20 units/day, replenishment lead time of 5 days and safety stock of 30 units gives a reorder point of 130 units.",
    question: "Why is the lowest purchase price not always the lowest total cost?", answer: "Defects, delays, transport, inventory and rework can outweigh the initial price saving."
  },
  {
    subject: "Production Planning", tags: ["MRP", "Capacity", "Scheduling"],
    overview: "Production planning converts demand into feasible material, labor and equipment requirements and schedules.",
    points: ["The master production schedule states what finished items are needed and when.", "Material requirements planning uses the schedule, bill of materials and inventory records to calculate component needs.", "Capacity planning checks whether work centers can meet required loads; materials alone do not guarantee a feasible schedule.", "A bottleneck limits overall throughput. Protect its availability and avoid scheduling more work than it can process.", "Track schedule adherence, work in progress and changeover time. Replan using verified demand and shop-floor status."],
    example: "For 50 assemblies requiring two brackets each, gross bracket demand is 100. If 20 usable brackets are available and no other requirements apply, net demand is 80.",
    question: "What information does MRP need?", answer: "A production schedule, an accurate bill of materials, inventory status and replenishment lead times."
  },
  {
    subject: "Instrumentation Engineering", tags: ["Calibration", "4–20 mA", "Measurement"],
    overview: "Instrumentation measures process conditions and provides trustworthy signals for monitoring and control.",
    points: ["Range defines the measurement interval; span is its width. Accuracy, precision and resolution describe different properties.", "A 4–20 mA transmitter uses 4 mA as a live zero. Fault behavior depends on the transmitter and configuration.", "For a linear transmitter, value = lower range + (current − 4)/16 × span, with current in mA.", "Calibration compares readings with a traceable reference; adjustment changes the instrument response. Record as-found and as-left results.", "Installation affects measurement: check sensor location, impulse lines, shielding, grounding and environmental limits."],
    example: "For a 0–100 °C transmitter, 12 mA represents 50 °C. A disconnected loop must be treated as a fault, not automatically as a valid zero temperature.",
    question: "Is a highly repeatable instrument necessarily accurate?", answer: "No. It may consistently reproduce a biased value, so comparison with a reference is necessary."
  },
  {
    subject: "Industrial Safety", tags: ["Risk Assessment", "LOTO", "PPE"],
    overview: "Industrial safety identifies hazards and controls risk before people are exposed. These revision notes do not replace site procedures or qualified training.",
    points: ["A hazard is a source of potential harm; risk considers likelihood and severity in the actual task.", "Use the hierarchy of controls: elimination, substitution, engineering controls, administrative controls and PPE.", "Lockout/tagout addresses unexpected startup and stored energy. Identify electrical, mechanical, hydraulic, pneumatic, thermal and other sources.", "Use permits and qualified supervision for tasks such as confined-space entry and hot work where required.", "Report near misses and unsafe conditions. An emergency stop is not a replacement for safe isolation during maintenance."],
    example: "A guarded conveyor still needs controlled isolation before clearing a jam inside the danger zone. Stopping it from the operator panel alone does not prevent unexpected startup.",
    question: "Why should PPE not be the first control selected?", answer: "Higher-level controls can remove or reduce the hazard at its source, while PPE depends on correct selection and use."
  },
  {
    subject: "Maintenance Planning", tags: ["Preventive", "Predictive", "Reliability"],
    overview: "Maintenance planning prepares work so equipment can be serviced safely with the right people, parts, tools and time.",
    points: ["Corrective maintenance repairs faults; preventive maintenance follows scheduled tasks; condition-based maintenance responds to measured condition.", "Prioritize work by safety, environmental impact and operational criticality rather than treating all assets equally.", "A job plan includes scope, isolation requirements, parts, tools, labor and acceptance checks.", "MTBF describes average operating time between failures for repairable equipment; MTTR describes average repair time under a stated definition.", "Close work orders with actual findings and causes. Use repeated failure data to improve plans instead of merely increasing inspections."],
    example: "A critical pump shows increasing vibration. Plan inspection with an approved shutdown, spare bearing, alignment tools and a post-maintenance vibration check.",
    question: "How does planning differ from scheduling?", answer: "Planning defines how and with what resources to do the work; scheduling decides when and by whom it will be done."
  },
  {
    subject: "SCADA Systems", tags: ["HMI", "Alarms", "Historian"],
    overview: "Supervisory Control and Data Acquisition systems collect field data, display operating conditions and support supervisory commands.",
    points: ["A typical system includes PLCs or RTUs, communication networks, supervisory servers and operator interfaces.", "SCADA supervises processes; fast local control normally remains in the field controller.", "A historian stores timestamped process data for trends and investigation. Account for time synchronization and signal quality.", "Alarms should indicate conditions requiring operator action, with clear priorities and responses. Excessive nuisance alarms hide important events.", "Use role-based access, network segmentation, controlled remote access and tested backups. A displayed command must not bypass local safety logic."],
    example: "A water station displays tank level, pump status and communication quality. If the link fails, the PLC continues its safe local control and SCADA marks the values stale.",
    question: "Why should stale data be marked clearly?", answer: "Operators might otherwise mistake an old value for the current process condition."
  },
  {
    subject: "Additive Manufacturing", tags: ["3D Printing", "Slicing", "Design"],
    overview: "Additive manufacturing builds parts layer by layer from digital geometry. Process selection depends on material, accuracy, strength and intended use.",
    points: ["Material extrusion deposits softened material; vat photopolymerization cures resin; powder-bed processes consolidate selected powder regions.", "The workflow includes CAD preparation, orientation, support design, slicing, printing and post-processing.", "Build orientation affects support needs, surface finish and mechanical properties. Layered parts may be anisotropic.", "Account for shrinkage, distortion, minimum feature size and dimensional tolerances. Validate critical features after post-processing.", "Follow controls for hot surfaces, fumes, resins and combustible powders. A successful print alone does not qualify a safety-critical part."],
    example: "A fixture printed by material extrusion is oriented to reduce load across weak layer interfaces, then checked for fit and tested under the intended working load.",
    question: "Why does orientation affect strength?", answer: "Bonding between layers can differ from strength within a layer, so load direction relative to layers matters."
  },
];

export const additionalStudyMaterials: StudyMaterial[] = lessons.map((lesson, index) => ({
  id: `notes-${index + 4}`,
  subject: lesson.subject,
  type: "Notes",
  title: `${lesson.subject} — Revision Notes`,
  author: "Tayari Jeet Ki • Original study notes",
  pages: 1,
  tags: lesson.tags,
  content: `${lesson.subject}\nREVISION NOTES\n\nOVERVIEW\n${lesson.overview}\n\nKEY CONCEPTS\n${lesson.points.map((point, i) => `${i + 1}. ${point}`).join("\n\n")}\n\nWORKED EXAMPLE\n${lesson.example}\n\nSELF-CHECK\n${lesson.question}\n\nANSWER\n${lesson.answer}\n\nFor revision only. Follow manufacturer instructions, applicable standards and approved site procedures for practical work.`,
}));

export function filterStudyMaterials(materials: StudyMaterial[], search: string, subject: string) {
  const query = search.trim().toLowerCase();
  return materials.filter((material) =>
    (subject === "All subjects" || material.subject === subject) &&
    `${material.title} ${material.subject} ${material.tags.join(" ")} ${material.content}`.toLowerCase().includes(query),
  );
}

export function downloadStudyMaterial(material: StudyMaterial) {
  const url = material.originalFile?.url ?? URL.createObjectURL(new Blob([material.content], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = material.originalFile?.filename ?? `${material.subject.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-notes.txt`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  if (!material.originalFile) setTimeout(() => URL.revokeObjectURL(url), 30_000);
}