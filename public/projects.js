window.PORTFOLIO_PROJECTS = [
  {
    id: "sathi",
    name: "Sathi",
    category: "ai",
    type: "AI AGENTS / GRAPH MEMORY",
    statusLabel: "Hackathon / Prototype",
    summary:
      "A second-brain graph memory agent designed to help multiple agents share context, remember bugs across sessions, and explain their reasoning.",
    detail:
      "Sathi explores shared graph memory for multi-agent collaboration. Its repository describes three agents sharing a FalkorDB graph to remember bugs across sessions and reduce repeated team mistakes. The project also documents a mock fallback that can run without Docker.",
    problem:
      "Multi-agent workflows often lose context across sessions, causing agents to repeat past debugging mistakes and make unexplainable decisions.",
    solution:
      "Connect three specialized agents to a shared FalkorDB knowledge graph so bug history, context relationships, and reasoning trails persist across runs.",
    features: [
      "Shared graph memory backed by FalkorDB for multi-agent context persistence",
      "Cross-session bug memory to reduce repeated errors across tasks",
      "Traceable reasoning context derived from graph relationships",
      "Mock fallback mode documented in the repository for running without Docker"
    ],
    implementation:
      "Implemented in Python around a graph-memory schema where agents read and write structured context nodes and relationships in FalkorDB, with a lightweight mock fallback for local exploration.",
    stack: ["Python", "Graph Memory", "Multi-agent systems", "FalkorDB"],
    repo: "https://github.com/Purnashish07/Sathi---Your-Second-Brain-Graph-Memory-Agent",
    video: "https://youtu.be/W8bz6LKrlqQ",
    mark: "S"
  },
  {
    id: "commitpilot",
    name: "CommitPilot AI",
    category: "ai",
    type: "AI / DEVELOPER TOOLS",
    statusLabel: "Prototype / MCP Agent",
    summary:
      "An AI-driven commitment tracker and execution engine built around MCP, a FastAPI backend, and a React interface.",
    detail:
      "The public repository describes a commitment-tracking and execution workflow with transparent MCP tool specifications. The documented stack includes React 18, TypeScript, Tailwind CSS, FastAPI, Pydantic, and SQLite. Its AI layer is described as Bedrock-simulated and designed for a future AWS Bedrock connection.",
    problem:
      "Developers and teams accumulate scattered engineering commitments without structured MCP tool definitions connecting tracking to execution.",
    solution:
      "Build an end-to-end commitment tracker and execution workflow exposing transparent Model Context Protocol (MCP) tool specifications through FastAPI and a React UI.",
    features: [
      "Transparent MCP tool specifications for structured agent execution",
      "FastAPI backend with Pydantic validation and SQLite persistence",
      "React 18 + TypeScript + Tailwind CSS dashboard interface",
      "Bedrock-simulated AI layer architected for future AWS Bedrock integration"
    ],
    implementation:
      "Built as a decoupled React 18 frontend communicating with a FastAPI REST service backed by SQLite, with explicit schemas defining how commitments and MCP actions are validated.",
    stack: ["React 18", "TypeScript", "FastAPI", "MCP", "SQLite"],
    repo: "https://github.com/Purnashish07/commitpilot-ai-mcp-agent",
    mark: "CP"
  },
  {
    id: "edupath",
    name: "EduPath",
    category: "ai",
    type: "AI / LEARNING INTELLIGENCE",
    statusLabel: "Full-Stack Prototype",
    summary:
      "A learning and career navigator that maps skill gaps into adaptive learning paths, weekly actions, and progress signals.",
    detail:
      "EduPath is documented as a full-stack learning and career navigator. The repository lists profile extraction, skill-gap analysis, adaptive learning paths, task tracking, practice and project generation, a context-aware assistant, and PostgreSQL persistence. A demo mode is explicitly distinguished from persistent production accounts.",
    problem:
      "Students and early-career builders often know their target role but lack a structured way to map current skills against role expectations and turn gaps into weekly steps.",
    solution:
      "Create an adaptive learning navigator that extracts learner profiles, identifies skill gaps, generates weekly actions and practice projects, and tracks progress.",
    features: [
      "Profile extraction and structured skill-gap analysis",
      "Adaptive learning roadmaps with weekly actionable tasks",
      "Practice and project prompt generation with a context-aware assistant",
      "PostgreSQL persistence with explicit separation between demo mode and persistent accounts"
    ],
    implementation:
      "Full-stack TypeScript application combining a React + Vite frontend with an Express API and PostgreSQL database schema for learner profiles, roadmaps, and progress tracking.",
    stack: ["React", "TypeScript", "Vite", "Express", "PostgreSQL"],
    repo: "https://github.com/Purnashish07/EduPath-Personalized-Learning-Skill-Gap-AI-Agent",
    demo: "https://frontend-nu-henna-f3teo1ejli.vercel.app/",
    mark: "E"
  },
  {
    id: "autoguard",
    name: "AutoGuard AI",
    category: "ai",
    type: "AI / PREDICTIVE MAINTENANCE",
    statusLabel: "Hackathon MVP · Synthetic Telemetry",
    summary:
      "A vehicle-health intelligence prototype combining simulated telemetry, a health-analysis API, and a fleet dashboard.",
    detail:
      "The repository documents a hackathon MVP with a Python telemetry simulator, FastAPI, WebSocket updates, SQLite persistence, and a Next.js dashboard. Important scope note: the telemetry is synthetic and the health indicator is rules-based; it is not a validated failure-probability or remaining-useful-life model.",
    problem:
      "Exploring real-time fleet monitoring architectures requires streaming telemetry, live dashboard updates, and historical inspection in a unified prototype.",
    solution:
      "Combine a Python synthetic telemetry generator, a FastAPI analysis and WebSocket service, SQLite storage, and a Next.js fleet monitoring interface.",
    features: [
      "Python synthetic telemetry stream simulator for prototype testing",
      "Real-time WebSocket updates pushed from FastAPI to the Next.js dashboard",
      "Rules-based health indicator API for prototype alert demonstrations",
      "SQLite persistence for inspecting recorded synthetic telemetry snapshots"
    ],
    implementation:
      "Built as a hackathon MVP: Python generates synthetic sensor telemetry, FastAPI evaluates transparent rule thresholds and streams updates over WebSockets, and Next.js renders the fleet view. Note: all telemetry is synthetic and scores are rules-based demo indicators, not validated predictive failure models.",
    stack: ["Python", "FastAPI", "WebSockets", "Next.js", "TypeScript"],
    repo: "https://github.com/Purnashish07/AutoGuard-AI-Real-Time-Vehicle-Health-Intelligence-Predictive-Maintenance-Platform",
    mark: "AG"
  },
  {
    id: "aquapredict",
    name: "AquaPredict AI",
    category: "ai",
    type: "AI / ENVIRONMENTAL INTELLIGENCE",
    statusLabel: "Prototype / Synthetic Data",
    summary:
      "A Flask-based water-purifier monitoring prototype with demo readings, SQLite storage, rule-based alerts, and experimental Random Forest filter-health predictions.",
    detail:
      "AquaPredict AI is a Python and Flask proof of concept for monitoring water-purifier operating patterns. Its public repository documents a dashboard for flow, TDS, pressure, cumulative volume, reading history, and rule-based alerts, backed by SQLite. It also includes experimental Random Forest filter-health classification, feature-importance explainability, JSON APIs, CSV export, and a starter ESP32 ingestion example.",
    problem:
      "Water-purifier monitoring prototypes need a clear way to store sensor readings, surface threshold-based alerts, and explore filter-health predictions without presenting experimental estimates as verified safety conclusions.",
    solution:
      "Create a Flask dashboard and API that stores readings in SQLite, generates demo data for local exploration, evaluates rule-based alerts, and exposes an experimental Random Forest prediction and feature-importance view.",
    features: [
      "Dashboard for flow, TDS, pressure, cumulative volume, reading history, and rule-based alerts",
      "SQLite-backed storage with JSON APIs for summary, readings, alerts, simulation, ingestion, prediction, explainability, CSV export, and health checks",
      "Experimental Random Forest classification for Healthy, Degrading, and Critical states with confidence scores",
      "Global feature-importance visualization and a starter ESP32 JSON-ingestion sketch"
    ],
    implementation:
      "Built around a Flask application factory and SQLite persistence, with a Random Forest classifier loaded through Joblib for experimental inference. The frontend uses HTML, CSS, JavaScript, and Chart.js, while the repository also provides an ESP32 starter sketch for LAN-based JSON ingestion. The included model is trained only on synthetic data and is explicitly not validated for real-world filter diagnosis or water safety.",
    stack: ["Python", "Flask", "SQLite", "Random Forest", "Chart.js", "ESP32"],
    repo: "https://github.com/Purnashish07/AquaPredict_AI",
    demo: "https://aqua-predict-ai-qlyv-alpha.vercel.app/",
    mark: "A"
  },
  {
    id: "medilens",
    name: "MediLens",
    category: "fullstack",
    type: "FULL STACK / DOCUMENT ANALYSIS",
    statusLabel: "Informational Prototype (Non-Diagnostic)",
    summary:
      "A medical report analysis prototype that extracts lab values, checks reference ranges, and flags patterns for human review.",
    detail:
      "The repository documents PDF text extraction, marker reference ranges, transparent multi-marker rules, review flags, and report export. Its README notes that extraction and matching can be heuristic and should always be checked against the original report. This is an informational prototype, not a medical diagnosis tool.",
    problem:
      "Lab report PDFs contain dense numeric markers that are difficult for laypeople to organize and prepare for follow-up discussions with a qualified clinician.",
    solution:
      "Build an informational document-parsing prototype that extracts lab values using PDF.js, compares them against reference ranges, and highlights items for human review.",
    features: [
      "Client/server PDF text extraction using PDF.js",
      "Reference-range comparison and transparent multi-marker rule checks",
      "Structured review flags and exportable summary view",
      "Explicit non-diagnostic disclaimer advising verification against original lab reports"
    ],
    implementation:
      "Built with JavaScript, Node.js, PDF.js, and deterministic rule checks. Heuristic extraction means outputs are strictly informational and must be verified against the original report; MediLens is not a medical diagnosis system.",
    stack: ["JavaScript", "Node.js", "PDF.js", "Rule-based analysis"],
    repo: "https://github.com/Purnashish07/Intelligent-medical-report-analyzer",
    demo: "https://intelligent-medical-report-analyzer.vercel.app/",
    mark: "M"
  },
  {
    id: "securescan",
    name: "SecureScan",
    category: "security",
    type: "CYBERSECURITY / WEB SCANNER",
    statusLabel: "Security Utility / Prototype",
    summary:
      "A Python-based web security configuration scanner with a web interface and report-generation workflow.",
    detail:
      "The repository describes a lightweight web security configuration scanner built with Flask, Requests, Tailwind CSS, and vanilla JavaScript. The public README also lists a live application and a demonstration walkthrough.",
    problem:
      "Developers testing small web apps often overlook foundational HTTP security headers and baseline configuration checks before deployment.",
    solution:
      "Provide a lightweight web-based configuration scanner that inspects target HTTP responses and generates an actionable summary report.",
    features: [
      "Automated inspection of baseline web security headers and configurations",
      "Flask + Requests backend service for HTTP probing",
      "Clean Tailwind CSS + vanilla JavaScript scan dashboard",
      "Structured report-generation workflow for reviewing findings"
    ],
    implementation:
      "Powered by Python, Flask, and Requests on the backend to inspect public HTTP response configurations, paired with a Tailwind CSS and vanilla JavaScript frontend.",
    stack: ["Python", "Flask", "Requests", "Tailwind CSS", "JavaScript"],
    repo: "https://github.com/Purnashish07/automated-web-security-scanner",
    demo: "https://automated-web-security-scanner-abxd.vercel.app/",
    mark: "S"
  },
  {
    id: "skillproof",
    name: "SkillProofAI",
    category: "ai",
    type: "CAREER TECH / SKILL EVIDENCE",
    statusLabel: "Deterministic Career Tool",
    summary:
      "A career-readiness tool that compares resume evidence against a job description and highlights skill coverage.",
    detail:
      "SkillProofAI extracts selectable text from PDF resumes and matches it to a job description, showing evidence snippets for direct, partial, or missing skill signals. The repository explicitly describes its analysis engine as deterministic and taxonomy-based rather than generative AI.",
    problem:
      "Opaque resume scorers often output arbitrary numbers without showing which exact lines in a resume support or miss a job description's requirements.",
    solution:
      "Extract selectable text from PDF resumes and run deterministic taxonomy matching against job descriptions, surfacing concrete evidence snippets.",
    features: [
      "PDF text extraction via PyMuPDF for selectable resume content",
      "Deterministic, taxonomy-based skill matching (not generative AI)",
      "Evidence snippets showing direct, partial, and missing skill coverage",
      "FastAPI + SQLite backend paired with a React + Vite interface"
    ],
    implementation:
      "Built with React and Vite on the frontend and FastAPI, PyMuPDF, and SQLite on the backend, using transparent deterministic taxonomy matching rather than generative LLM scoring.",
    stack: ["React", "Vite", "FastAPI", "Python", "SQLite", "PyMuPDF"],
    repo: "https://github.com/Purnashish07/SkillProofAI",
    demo: "https://skill-proof-ai-brown.vercel.app/",
    mark: "SP"
  }
];
