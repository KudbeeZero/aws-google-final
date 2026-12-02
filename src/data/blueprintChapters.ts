import { ExamConfidenceReport } from "../services/readinessService";
import { AwsPillarId } from "../types/workforce";
import { LootRarity } from "../services/gamificationService";

export interface ChapterQuestion {
  prompt: string;
  options: string[];
  correctIndex: number;
  rationale: string;
}

export interface BlueprintDiagramNode {
  id: string;
  label: string;
  shortRole: string;
  category: "edge" | "compute" | "storage" | "security" | "governance" | "economics";
  x: number;
  y: number;
  examRule: string;
  pillarNote: string;
  segmentIndex: number;
}

export interface BlueprintDiagramEdge {
  id: string;
  from: string;
  to: string;
  label: string;
  flowType?: "traffic" | "security" | "telemetry" | "billing";
}

export interface BlueprintVisualCue {
  id: string;
  label: string;
  summary: string;
  segmentIndices: number[];
  nodeIds: string[];
  edgeIds: string[];
}

export interface BlueprintChapter {
  id: string;
  number: string;
  shortTitle: string;
  title: string;
  analogy: string;
  domainTag: string;
  domainId: "cloud-concepts" | "security-compliance" | "cloud-technology" | "billing-pricing";
  pillarId: AwsPillarId;
  archScenarioId: "3-tier-vpc" | "cloudfront-s3" | "serverless-api";
  durationLabel: string;
  durationSeconds: number;
  summary: string;
  keyTakeaways: string[];
  audioScript: string;
  diagramTitle: string;
  diagramSubtitle: string;
  nodes: BlueprintDiagramNode[];
  edges: BlueprintDiagramEdge[];
  visualCues: BlueprintVisualCue[];
  question: ChapterQuestion;
}

export interface AdaptiveBlueprintPlaylist {
  id: string;
  targetTitle: string;
  targetReason: string;
  targetPillarLabel: string;
  targetScorePct: number | null;
  chapters: BlueprintChapter[];
  completedCount: number;
  totalDurationLabel: string;
}

export interface BlueprintQuestDefinition {
  id: string;
  title: string;
  description: string;
  xpReward: number;
  crateRarity?: LootRarity;
  targetCount: number;
}

export interface EvaluatedBlueprintQuest extends BlueprintQuestDefinition {
  currentCount: number;
  isEligible: boolean;
  isClaimed: boolean;
}

export const BLUEPRINT_CHAPTERS: BlueprintChapter[] = [
  {
    id: "blueprint-ch-1",
    number: "01",
    shortTitle: "Global Infra",
    title: "Global Infrastructure: Building the Foundation",
    analogy: "Skyscraper Foundation & Bedrock",
    domainTag: "Domain 1 & 3 · Cloud Concepts & Technology",
    domainId: "cloud-concepts",
    pillarId: "reliability",
    archScenarioId: "3-tier-vpc",
    durationLabel: "~1m 20s",
    durationSeconds: 80,
    summary:
      "Treat AWS Cloud architecture like designing a digital skyscraper rather than memorizing 200 disconnected services. Every resilient workload rests on physically isolated Availability Zones inside carefully chosen Regions.",
    keyTakeaways: [
      "An Availability Zone (AZ) is one or more discrete data centers with redundant power, networking, and connectivity inside an AWS Region.",
      "AZs sit in physically separate buildings miles apart to survive local floods or grid outages, connected by ultra-low latency private fiber for static stability (Multi-AZ).",
      "Choose an AWS Region using four weighted factors: Compliance & Data Residency laws, Latency to end users, Service Availability, and Pricing variations.",
    ],
    audioScript:
      "Chapter 1 covers Global Infrastructure and building the cloud foundation. Imagine designing a digital skyscraper instead of memorizing two hundred isolated acronyms. Every resilient AWS workload starts with Availability Zones inside a geographic AWS Region. Each Availability Zone consists of one or more discrete data centers miles apart with redundant power and private fiber links for Multi-AZ stability. Edge Locations sit even closer to users globally to cache static assets via Amazon CloudFront with minimal latency. When choosing which Region to deploy in, weigh compliance and residency laws first, followed by user latency, service availability, and regional pricing.",
    diagramTitle: "Region, Multi-AZ Fiber Mesh & Edge Topology",
    diagramSubtitle: "Click any component to inspect exam rules and jump narration.",
    nodes: [
      {
        id: "edge",
        label: "Edge Locations",
        shortRole: "Global CDN Cache",
        category: "edge",
        x: 105,
        y: 155,
        examRule: "Used by CloudFront and Route 53 to serve cached content closest to end users.",
        pillarNote: "Performance Efficiency · Cuts round-trip latency globally.",
        segmentIndex: 4,
      },
      {
        id: "region",
        label: "AWS Region",
        shortRole: "Data Residency Scope",
        category: "governance",
        x: 300,
        y: 72,
        examRule: "Pick a Region first for Compliance & Data Residency laws, then Latency, Services, and Pricing.",
        pillarNote: "Reliability & Compliance · Isolated geographic territory.",
        segmentIndex: 2,
      },
      {
        id: "az-a",
        label: "Availability Zone A",
        shortRole: "Primary Data Center",
        category: "compute",
        x: 345,
        y: 225,
        examRule: "One or more discrete buildings with independent power, cooling, and security.",
        pillarNote: "Reliability · Isolated from AZ-B facility failures.",
        segmentIndex: 3,
      },
      {
        id: "az-b",
        label: "Availability Zone B",
        shortRole: "Standby Multi-AZ",
        category: "storage",
        x: 590,
        y: 225,
        examRule: "Synchronous replication across AZs over private ultra-low latency fiber prevents single-site outages.",
        pillarNote: "Reliability · Static stability during power or flood events.",
        segmentIndex: 3,
      },
      {
        id: "factors",
        label: "4 Region Criteria",
        shortRole: "Compliance · Latency",
        category: "economics",
        x: 590,
        y: 72,
        examRule: "Compliance overrides lower price whenever data sovereignty laws apply.",
        pillarNote: "Cost & Governance · Balances legal rules with compute rates.",
        segmentIndex: 5,
      },
    ],
    edges: [
      { id: "e1", from: "edge", to: "region", label: "Origin Fetch", flowType: "traffic" },
      { id: "e2", from: "region", to: "az-a", label: "Public/Private Subnets", flowType: "traffic" },
      { id: "e3", from: "az-a", to: "az-b", label: "Private Multi-AZ Fiber", flowType: "security" },
      { id: "e4", from: "region", to: "factors", label: "Weighted Selection", flowType: "telemetry" },
    ],
    visualCues: [
      {
        id: "ch1-cue-1",
        label: "Foundation Overview",
        summary: "Building resilient cloud systems begins at the geographic Region boundary.",
        segmentIndices: [0, 1, 2],
        nodeIds: ["region"],
        edgeIds: ["e2"],
      },
      {
        id: "ch1-cue-2",
        label: "Multi-AZ Isolation",
        summary: "Physically separated AZs replicate synchronously over private low-latency fiber.",
        segmentIndices: [3],
        nodeIds: ["az-a", "az-b"],
        edgeIds: ["e3"],
      },
      {
        id: "ch1-cue-3",
        label: "Global Edge Caching",
        summary: "Edge Locations bring CloudFront caches and DNS resolution close to users.",
        segmentIndices: [4],
        nodeIds: ["edge"],
        edgeIds: ["e1"],
      },
      {
        id: "ch1-cue-4",
        label: "4 Region Selection Factors",
        summary: "Compliance, Latency, Service Availability, and Regional Pricing guide deployment.",
        segmentIndices: [5],
        nodeIds: ["region", "factors"],
        edgeIds: ["e4"],
      },
    ],
    question: {
      prompt:
        "A European healthcare startup must guarantee patient records never leave Germany while keeping synchronous database replication resilient to a single data-center power outage. Which architectural choice satisfies both rules?",
      options: [
        "Deploy across multiple Availability Zones within the eu-central-1 (Frankfurt) Region",
        "Deploy a single EC2 instance in us-east-1 with S3 Cross-Region Replication to Tokyo",
        "Use a single Availability Zone with two identical server racks for redundancy",
        "Place CloudFront edge caches in front of an on-premises server in London",
      ],
      correctIndex: 0,
      rationale:
        "Multiple Availability Zones inside eu-central-1 keep data strictly inside Germany (Compliance & Data Residency) while protecting against facility-level power or flood outages over low-latency private links.",
    },
  },
  {
    id: "blueprint-ch-2",
    number: "02",
    shortTitle: "Well-Architected",
    title: "Well-Architected Framework: Raising the Structural Pillars",
    analogy: "Load-Bearing Structural Columns",
    domainTag: "Domain 1 & 3 · Architecture & Reliability",
    domainId: "cloud-concepts",
    pillarId: "reliability",
    archScenarioId: "3-tier-vpc",
    durationLabel: "~1m 35s",
    durationSeconds: 95,
    summary:
      "The AWS Well-Architected Framework turns uptime and recovery goals into measurable engineering targets. Balancing RTO, RPO, and automated rollbacks prevents human hesitation during bad deployments.",
    keyTakeaways: [
      "Core structural pillars: Operational Excellence, Security, Reliability, Performance Efficiency, Cost Optimization, and Sustainability.",
      "RTO (Recovery Time Objective) is your maximum acceptable downtime delay to restore service; RPO (Recovery Point Objective) is your maximum acceptable data-loss window since the last backup.",
      "Automated Rollbacks follow Plan -> Test -> Rollback: test in a mirrored network with an automated runner, and automatically revert when failure thresholds trigger to preserve RTO.",
    ],
    audioScript:
      "Chapter 2 raises the structural columns of the AWS Well-Architected Framework. Six pillars guide every sound architecture: Operational Excellence, Security, Reliability, Performance Efficiency, Cost Optimization, and Sustainability. On the exam, sharply distinguish RTO from RPO. Recovery Time Objective measures maximum tolerable downtime before systems come back online. Recovery Point Objective measures maximum acceptable data loss measured backward to your last checkpoint. To safeguard tight recovery targets, implement Automated Rollbacks using Plan, Test, and Rollback inside a mirrored environment so faulty updates revert instantly without human delay.",
    diagramTitle: "Recovery Targets & Automated Rollback Pipeline",
    diagramSubtitle: "Watch how RPO snapshots, RTO restore speed, and rollback automation connect.",
    nodes: [
      {
        id: "pillars",
        label: "6 Well-Architected Pillars",
        shortRole: "Design Guardrails",
        category: "governance",
        x: 115,
        y: 155,
        examRule: "All 6 pillars balance trade-offs; Sustainability was added as the sixth pillar.",
        pillarNote: "Operational Excellence · Guides architecture reviews via AWS Well-Architected Tool.",
        segmentIndex: 1,
      },
      {
        id: "rpo-vault",
        label: "RPO Replication",
        shortRole: "Max Data Loss Window",
        category: "storage",
        x: 325,
        y: 78,
        examRule: "RPO answers: how many minutes of transactions can we afford to lose?",
        pillarNote: "Reliability · Controlled by backup frequency and continuous replication.",
        segmentIndex: 4,
      },
      {
        id: "rto-failover",
        label: "RTO Failover",
        shortRole: "Max Downtime SLA",
        category: "compute",
        x: 325,
        y: 232,
        examRule: "RTO answers: how fast must the system recover and resume serving traffic?",
        pillarNote: "Reliability · Pilot Light vs Warm Standby vs Active-Active speed.",
        segmentIndex: 3,
      },
      {
        id: "canary",
        label: "Mirrored Test Runner",
        shortRole: "Plan & Test Stage",
        category: "security",
        x: 565,
        y: 78,
        examRule: "Validate changes in a mirrored test environment before full production rollout.",
        pillarNote: "Operational Excellence · Reduces blast radius of bad software releases.",
        segmentIndex: 5,
      },
      {
        id: "rollback",
        label: "Automated Rollback",
        shortRole: "Zero Human Delay",
        category: "edge",
        x: 565,
        y: 232,
        examRule: "Automatic alarm-driven reversion restores the known good release to protect RTO.",
        pillarNote: "Reliability · Eliminates manual SSH debugging during outages.",
        segmentIndex: 5,
      },
    ],
    edges: [
      { id: "e1", from: "pillars", to: "rpo-vault", label: "Data Durability", flowType: "telemetry" },
      { id: "e2", from: "pillars", to: "rto-failover", label: "Recovery SLA", flowType: "traffic" },
      { id: "e3", from: "rpo-vault", to: "canary", label: "Known Good State", flowType: "security" },
      { id: "e4", from: "canary", to: "rollback", label: "Threshold Trip -> Revert", flowType: "traffic" },
      { id: "e5", from: "rollback", to: "rto-failover", label: "Preserves RTO", flowType: "telemetry" },
    ],
    visualCues: [
      {
        id: "ch2-cue-1",
        label: "Six Pillars Foundation",
        summary: "Operational Excellence, Security, Reliability, Performance, Cost, and Sustainability.",
        segmentIndices: [0, 1],
        nodeIds: ["pillars"],
        edgeIds: ["e1", "e2"],
      },
      {
        id: "ch2-cue-2",
        label: "RTO Downtime Tolerance",
        summary: "RTO governs how quickly workloads must recover after disruption.",
        segmentIndices: [2, 3],
        nodeIds: ["rto-failover"],
        edgeIds: ["e2"],
      },
      {
        id: "ch2-cue-3",
        label: "RPO Data-Loss Boundary",
        summary: "RPO defines the maximum time gap between backups or replicas.",
        segmentIndices: [4],
        nodeIds: ["rpo-vault"],
        edgeIds: ["e1", "e3"],
      },
      {
        id: "ch2-cue-4",
        label: "Plan -> Test -> Rollback",
        summary: "Automated runners trigger instant rollbacks when failure thresholds breach.",
        segmentIndices: [5],
        nodeIds: ["canary", "rollback", "rto-failover"],
        edgeIds: ["e4", "e5"],
      },
    ],
    question: {
      prompt:
        "An e-commerce checkout platform can lose at most 5 minutes of recent transactions during an outage (data loss tolerance) and must be back online within 15 minutes (downtime tolerance). How do these map to AWS recovery objectives?",
      options: [
        "RPO = 5 minutes; RTO = 15 minutes",
        "RTO = 5 minutes; RPO = 15 minutes",
        "Both RPO and RTO equal 20 minutes combined",
        "RPO applies only to Spot Instances, while RTO applies to S3 Glacier",
      ],
      correctIndex: 0,
      rationale:
        "RPO (Recovery Point Objective) governs acceptable data loss back to the last backup (5 minutes), whereas RTO (Recovery Time Objective) governs acceptable downtime delay to restore service (15 minutes).",
    },
  },
  {
    id: "blueprint-ch-3",
    number: "03",
    shortTitle: "Security & Incidents",
    title: "Security & Incidents: Installing the Security System",
    analogy: "Biometric Access & Automated Sprinklers",
    domainTag: "Domain 2 · Security & Compliance (30% Exam Weight)",
    domainId: "security-compliance",
    pillarId: "security",
    archScenarioId: "cloudfront-s3",
    durationLabel: "~1m 25s",
    durationSeconds: 85,
    summary:
      "Security (Domain 2) carries the heaviest weight on CLF-C02. Eliminate static long-lived keys wherever possible, isolate workloads by account, and automate incident detection through runbooks.",
    keyTakeaways: [
      "Enforce Least Privilege: audit permissions continuously and avoid static IAM access keys by using IAM Roles for temporary credentials.",
      "If long-term IAM access keys are unavoidable, rotate them at least every 90 days and isolate distinct workloads into separate AWS accounts as hard guardrails.",
      "Automated Incident Pipeline: CloudWatch / EventBridge detects anomalies -> AWS Incident Manager centralizes triage -> AWS Systems Manager (SSM) executes predefined Automation Runbooks to slash MTTR.",
    ],
    audioScript:
      "Chapter 3 installs your cloud security and automated incident response system. Security carries thirty percent of the CLF-C02 exam and centers on least privilege access. Always prefer IAM Roles issuing short-lived temporary STS credentials rather than hardcoded access keys. When legacy scripts require static IAM keys, rotate them at least every ninety days and isolate workloads across separate AWS accounts. For operational security events, CloudWatch and EventBridge detect anomalies immediately and route alerts into AWS Incident Manager. Incident Manager then triggers AWS Systems Manager Automation runbooks to remediate faults automatically and slash Mean Time to Resolution.",
    diagramTitle: "Zero-Trust Identity & Automated MTTR Pipeline",
    diagramSubtitle: "Follow IAM temporary credentials and automated incident remediation end to end.",
    nodes: [
      {
        id: "iam-roles",
        label: "IAM Roles (STS)",
        shortRole: "Temporary Credentials",
        category: "security",
        x: 115,
        y: 80,
        examRule: "EC2 instances and Lambda functions must use IAM Roles instead of embedded access keys.",
        pillarNote: "Security · Eliminates static credential leaks.",
        segmentIndex: 2,
      },
      {
        id: "rotation",
        label: "90-Day Key & Accounts",
        shortRole: "Hard Blast Guardrail",
        category: "governance",
        x: 115,
        y: 230,
        examRule: "Rotate unavoidable static IAM user keys every 90 days; separate prod/dev by AWS Account.",
        pillarNote: "Security · AWS Organizations + SCPs enforce multi-account isolation.",
        segmentIndex: 3,
      },
      {
        id: "cloudwatch-eb",
        label: "CloudWatch / EventBridge",
        shortRole: "1. Detect Anomaly",
        category: "edge",
        x: 375,
        y: 155,
        examRule: "EventBridge routes security and operational state-change events in real time.",
        pillarNote: "Operational Excellence · Automated signal detection.",
        segmentIndex: 4,
      },
      {
        id: "incident-mgr",
        label: "AWS Incident Manager",
        shortRole: "2. Centralize Triage",
        category: "security",
        x: 590,
        y: 80,
        examRule: "Prepares predefined response plans and engages responders during critical alerts.",
        pillarNote: "Operational Excellence · Replaces ad-hoc panic triage.",
        segmentIndex: 4,
      },
      {
        id: "ssm-runbook",
        label: "Systems Manager (SSM)",
        shortRole: "3. Auto-Remediate",
        category: "compute",
        x: 590,
        y: 230,
        examRule: "SSM Automation executes runbooks without needing bastion SSH access.",
        pillarNote: "Security & Reliability · Cuts MTTR dramatically.",
        segmentIndex: 5,
      },
    ],
    edges: [
      { id: "e1", from: "iam-roles", to: "cloudwatch-eb", label: "STS Audit Trail", flowType: "security" },
      { id: "e2", from: "rotation", to: "cloudwatch-eb", label: "Key Age Alarms", flowType: "telemetry" },
      { id: "e3", from: "cloudwatch-eb", to: "incident-mgr", label: "Trigger Plan", flowType: "traffic" },
      { id: "e4", from: "incident-mgr", to: "ssm-runbook", label: "Execute Runbook", flowType: "security" },
    ],
    visualCues: [
      {
        id: "ch3-cue-1",
        label: "Least Privilege & Temporary Roles",
        summary: "IAM Roles issue short-lived STS tokens instead of risky static keys.",
        segmentIndices: [0, 1, 2],
        nodeIds: ["iam-roles"],
        edgeIds: ["e1"],
      },
      {
        id: "ch3-cue-2",
        label: "90-Day Rotation & Account Guardrails",
        summary: "Legacy keys rotate every 90 days while AWS Accounts isolate blast radius.",
        segmentIndices: [3],
        nodeIds: ["rotation"],
        edgeIds: ["e2"],
      },
      {
        id: "ch3-cue-3",
        label: "Real-Time Detection & Triage",
        summary: "CloudWatch and EventBridge fire alarms directly into AWS Incident Manager.",
        segmentIndices: [4],
        nodeIds: ["cloudwatch-eb", "incident-mgr"],
        edgeIds: ["e3"],
      },
      {
        id: "ch3-cue-4",
        label: "Automated SSM Remediation",
        summary: "Systems Manager executes predefined runbooks automatically to minimize MTTR.",
        segmentIndices: [5],
        nodeIds: ["ssm-runbook", "incident-mgr"],
        edgeIds: ["e4"],
      },
    ],
    question: {
      prompt:
        "A legacy script requires a static IAM user access key while migrating to IAM Roles. According to AWS security best practices highlighted in the blueprint, what is the maximum recommended interval for rotating that key?",
      options: [
        "Every 90 days",
        "Every 365 days",
        "Only after a security breach is reported in Trusted Advisor",
        "Once every 3 years alongside a Savings Plan renewal",
      ],
      correctIndex: 0,
      rationale:
        "While temporary IAM Role credentials are strongly preferred, unavoidable long-term IAM access keys must be audited and rotated at least every 90 days.",
    },
  },
  {
    id: "blueprint-ch-4",
    number: "04",
    shortTitle: "Support Plans",
    title: "AWS Support Plans: Establishing Building Management",
    analogy: "24/7 Concierge & Structural Engineering Retainer",
    domainTag: "Domain 4 · Billing, Pricing & Support",
    domainId: "billing-pricing",
    pillarId: "operational_excellence",
    archScenarioId: "cloudfront-s3",
    durationLabel: "~55s",
    durationSeconds: 55,
    summary:
      "Know exact response SLAs for every AWS Support tier. Exam scenarios frequently describe an outage severity and ask for the most cost-effective plan that guarantees the required response window.",
    keyTakeaways: [
      "Developer Support: Best for early experimentation and non-production workloads; technical guidance during Business Hours (< 12h/24h guidance).",
      "Business Support: Minimum tier for production workloads; 24/7 phone/chat/email access with < 1 hour response for urgent Production System Down cases.",
      "Enterprise Support: Mission-critical tier adding a Technical Account Manager (TAM) and < 5 minutes response time for Business-Critical System Down incidents (plus < 15 min on Enterprise On-Ramp).",
    ],
    audioScript:
      "Chapter 4 covers AWS Support Plans and guaranteed response SLAs. Basic Support includes account and billing checks only with zero technical case support. Developer Support suits testing and non-production workloads with business-hours email guidance. Business Support is the minimum tier for production apps, unlocking twenty-four seven engineering access with a response time under one hour for urgent production outages plus full Trusted Advisor checks. Enterprise Support serves mission-critical workloads with a dedicated Technical Account Manager and a guaranteed response under five minutes for business-critical system down incidents.",
    diagramTitle: "AWS Support Plan Escalation & SLA Ladder",
    diagramSubtitle: "Inspect SLA cutoffs and when the exam demands Business vs. Enterprise Support.",
    nodes: [
      {
        id: "basic",
        label: "Basic Support",
        shortRole: "Billing & Docs Only",
        category: "governance",
        x: 95,
        y: 155,
        examRule: "Free for every AWS account; includes Service Health Dashboard and core Trusted Advisor security checks.",
        pillarNote: "Cost Optimization · Zero technical support SLA.",
        segmentIndex: 1,
      },
      {
        id: "developer",
        label: "Developer Plan",
        shortRole: "Test / Non-Prod (< 12h)",
        category: "compute",
        x: 265,
        y: 155,
        examRule: "Technical guidance via email during business hours only; never pick for 24/7 production.",
        pillarNote: "Cost Optimization · Most economical tier for sandboxes.",
        segmentIndex: 2,
      },
      {
        id: "business",
        label: "Business Plan",
        shortRole: "Prod Baseline (< 1 hr)",
        category: "edge",
        x: 445,
        y: 155,
        examRule: "Minimum tier for production; adds 24/7 phone/chat/email, full Trusted Advisor, and Infrastructure Event Management eligibility.",
        pillarNote: "Operational Excellence · < 1 hour Urgent Production Down SLA.",
        segmentIndex: 3,
      },
      {
        id: "enterprise",
        label: "Enterprise Plan",
        shortRole: "Mission-Critical (< 5 min)",
        category: "security",
        x: 635,
        y: 155,
        examRule: "Required whenever a question mentions Technical Account Manager (TAM), Concierge, or < 5 minute response SLA.",
        pillarNote: "Reliability & Ops · Dedicated TAM + < 5 minute Business-Critical SLA.",
        segmentIndex: 4,
      },
    ],
    edges: [
      { id: "e1", from: "basic", to: "developer", label: "+ Email Guidance", flowType: "telemetry" },
      { id: "e2", from: "developer", to: "business", label: "+ 24/7 Prod < 1h", flowType: "traffic" },
      { id: "e3", from: "business", to: "enterprise", label: "+ TAM & < 5m SLA", flowType: "security" },
    ],
    visualCues: [
      {
        id: "ch4-cue-1",
        label: "Basic Account Baseline",
        summary: "Billing support and core security checks with no technical case SLA.",
        segmentIndices: [0, 1],
        nodeIds: ["basic"],
        edgeIds: ["e1"],
      },
      {
        id: "ch4-cue-2",
        label: "Developer Sandbox Tier",
        summary: "Business-hours email support designed strictly for experimentation.",
        segmentIndices: [2],
        nodeIds: ["developer"],
        edgeIds: ["e1"],
      },
      {
        id: "ch4-cue-3",
        label: "Business Production SLA",
        summary: "Minimum production tier with 24/7 engineers, full Trusted Advisor, and < 1 hour urgent SLA.",
        segmentIndices: [3],
        nodeIds: ["business"],
        edgeIds: ["e2"],
      },
      {
        id: "ch4-cue-4",
        label: "Enterprise TAM & < 5m Response",
        summary: "Adds a dedicated Technical Account Manager and < 5 minute critical response.",
        segmentIndices: [4],
        nodeIds: ["enterprise"],
        edgeIds: ["e3"],
      },
    ],
    question: {
      prompt:
        "A global financial trading platform requires unified operations support and a guaranteed maximum response time of under 5 minutes if a business-critical production system goes down. Which AWS Support plan is required?",
      options: [
        "AWS Enterprise Support",
        "AWS Business Support (< 1 hour SLA)",
        "AWS Developer Support (Business hours)",
        "AWS Basic Support (Billing & account only)",
      ],
      correctIndex: 0,
      rationale:
        "Only AWS Enterprise Support provides the < 5 minute SLA for Business-Critical System Down incidents (Business Support tops out at < 1 hour for Production System Down).",
    },
  },
  {
    id: "blueprint-ch-5",
    number: "05",
    shortTitle: "Cloud Economics",
    title: "Cloud Economics: Reviewing the Lease",
    analogy: "Flexible Lease vs Buying Empty Floors",
    domainTag: "Domain 1 & 4 · Cloud Value & Pricing Models",
    domainId: "billing-pricing",
    pillarId: "cost_optimization",
    archScenarioId: "serverless-api",
    durationLabel: "~1m 20s",
    durationSeconds: 80,
    summary:
      "Cloud economics replaces rigid upfront hardware guesses (CapEx) with elastic pay-as-you-go operations (OpEx), letting you blend On-Demand, Savings Plans, and Spot capacity by workload predictability.",
    keyTakeaways: [
      "CapEx -> OpEx: Stop spending millions upfront guessing peak capacity three years out; pay variable operating costs that scale automatically with real demand.",
      "On-Demand Instances: Pay by the hour or second with zero commitment—best for short-term, spiky, or unpredictable workloads.",
      "Savings Plans (1- or 3-year commitment): Major discounts in exchange for steady compute spend commitments.",
      "Spot Instances: Purchase spare AWS EC2 capacity at up to 90% discount—ideal for stateless, fault-tolerant, or interruptible batch jobs.",
    ],
    audioScript:
      "Chapter 5 examines Cloud Economics and EC2 compute purchasing options. Moving to AWS converts fixed Capital Expenditure into elastic Operational Expenditure where you pay strictly for capacity consumed. For unpredictable or spiky bursts with zero commitment, choose On-Demand Instances billed by the second or hour. For predictable steady-state compute over a one or three year period, Savings Plans deliver steep discounts up to seventy-two percent off. For stateless, fault-tolerant batch jobs that can survive two-minute interruption notices, Spot Instances tap spare AWS capacity for up to ninety percent savings.",
    diagramTitle: "OpEx Elasticity & Compute Purchasing Mix",
    diagramSubtitle: "Match each workload predictability curve to the lowest-cost EC2 commitment tier.",
    nodes: [
      {
        id: "opex-shift",
        label: "CapEx -> Variable OpEx",
        shortRole: "No Idle Hardware",
        category: "economics",
        x: 115,
        y: 155,
        examRule: "Trade fixed capital expense for variable expense—one of the 6 Advantages of Cloud Computing.",
        pillarNote: "Cost Optimization · Eliminates upfront data-center overprovisioning.",
        segmentIndex: 1,
      },
      {
        id: "on-demand",
        label: "On-Demand Instances",
        shortRole: "Spiky · 0 Commitment",
        category: "compute",
        x: 350,
        y: 72,
        examRule: "Pick On-Demand for short-term dev tests or unpredictable traffic that cannot be interrupted.",
        pillarNote: "Performance & Cost · Instant capacity without contracts.",
        segmentIndex: 2,
      },
      {
        id: "savings-plans",
        label: "Savings Plans",
        shortRole: "Steady · Up to 72% Off",
        category: "governance",
        x: 350,
        y: 232,
        examRule: "Commit to a $/hour spend for 1 or 3 years; applies flexibly across EC2 families, Fargate, and Lambda.",
        pillarNote: "Cost Optimization · Best for predictable 24/7 baseline workloads.",
        segmentIndex: 3,
      },
      {
        id: "spot",
        label: "Spot Instances",
        shortRole: "Batch · Up to 90% Off",
        category: "edge",
        x: 600,
        y: 155,
        examRule: "AWS gives a 2-minute interruption warning; ideal for stateless workers, CI/CD, and rendering.",
        pillarNote: "Cost Optimization · Maximum savings for interruptible compute.",
        segmentIndex: 4,
      },
    ],
    edges: [
      { id: "e1", from: "opex-shift", to: "on-demand", label: "Unpredictable Bursts", flowType: "traffic" },
      { id: "e2", from: "opex-shift", to: "savings-plans", label: "1- or 3-Yr Steady Baseline", flowType: "billing" },
      { id: "e3", from: "on-demand", to: "spot", label: "Stateless Batch Offload", flowType: "billing" },
      { id: "e4", from: "savings-plans", to: "spot", label: "Blended Compute Fleet", flowType: "telemetry" },
    ],
    visualCues: [
      {
        id: "ch5-cue-1",
        label: "CapEx to Variable OpEx",
        summary: "Pay as traffic scales instead of buying physical racks three years ahead.",
        segmentIndices: [0, 1],
        nodeIds: ["opex-shift"],
        edgeIds: ["e1", "e2"],
      },
      {
        id: "ch5-cue-2",
        label: "On-Demand Flexibility",
        summary: "Zero-commitment billing by the hour or second for spiky workloads.",
        segmentIndices: [2],
        nodeIds: ["on-demand"],
        edgeIds: ["e1"],
      },
      {
        id: "ch5-cue-3",
        label: "Savings Plans Commitment",
        summary: "1- or 3-year $/hr commitment delivers steep baseline discounts across compute.",
        segmentIndices: [3],
        nodeIds: ["savings-plans"],
        edgeIds: ["e2"],
      },
      {
        id: "ch5-cue-4",
        label: "Spot Spare Capacity",
        summary: "Up to 90% savings on spare EC2 instances for checkpointed, fault-tolerant jobs.",
        segmentIndices: [4],
        nodeIds: ["spot"],
        edgeIds: ["e3", "e4"],
      },
    ],
    question: {
      prompt:
        "A media studio runs nightly video transcoding jobs using stateless containers that can checkpoint and resume seamlessly if an instance is reclaimed. Which EC2 purchasing option delivers up to 90% savings?",
      options: [
        "Spot Instances",
        "On-Demand Instances",
        "Dedicated Hosts with no commitment",
        "1-Year Convertible Reserved Capacity without interruption",
      ],
      correctIndex: 0,
      rationale:
        "Spot Instances utilize spare AWS capacity at up to 90% discount and fit stateless, fault-tolerant, checkpointed workloads.",
    },
  },
  {
    id: "blueprint-ch-6",
    number: "06",
    shortTitle: "Capstone Loop",
    title: "Capstone: How Architectural Concepts Work Together",
    analogy: "Full Building Stress Test Under Live Load",
    domainTag: "Full CLF-C02 Synthesis",
    domainId: "cloud-technology",
    pillarId: "reliability",
    archScenarioId: "serverless-api",
    durationLabel: "~1m 10s",
    durationSeconds: 70,
    summary:
      "Real exam scenarios combine economics, reliability, automation, and support in a single chain reaction. Watch how Auto Scaling, CloudWatch Rollbacks, and Enterprise Support interlock during a live crisis.",
    keyTakeaways: [
      "1. Elastic Scale (Economics + Reliability): Sudden viral traffic triggers Auto Scaling automatically, converting demand into variable OpEx without pre-buying hardware.",
      "2. Self-Healing Rollback (Operations + Reliability): A buggy concurrent deploy triggers CloudWatch alarms; Automated Rollback restores the known good release in seconds, safeguarding RTO.",
      "3. Critical Escalation (Security + Support): Incident Manager runs SSM diagnostics while Enterprise Support engineers join inside 5 minutes to protect business continuity.",
    ],
    audioScript:
      "Chapter 6 weaves all foundational blueprints into one live stress test. Imagine a viral traffic surge hitting your checkout platform at the exact moment a buggy release rolls out. First, EC2 Auto Scaling provisions elastic Multi-AZ capacity automatically under a variable OpEx model. Second, Amazon CloudWatch detects rising HTTP error rates and triggers an Automated Rollback in seconds to preserve your RTO. Third, AWS Incident Manager runs Systems Manager automation diagnostics automatically. Finally, Enterprise Support engineers and your TAM join inside five minutes to verify full business continuity.",
    diagramTitle: "End-to-End Self-Healing Traffic Surge Loop",
    diagramSubtitle: "Step through how scaling, telemetry, rollback, and support interlock under load.",
    nodes: [
      {
        id: "autoscaling",
        label: "Multi-AZ Auto Scaling",
        shortRole: "T+00s Elastic Scale",
        category: "compute",
        x: 110,
        y: 155,
        examRule: "Elasticity scales out during peak traffic and scales in overnight to cut waste.",
        pillarNote: "Reliability + Cost · Variable OpEx absorption.",
        segmentIndex: 2,
      },
      {
        id: "cw-alarm",
        label: "CloudWatch Alarm",
        shortRole: "T+12s Error Spike",
        category: "governance",
        x: 300,
        y: 78,
        examRule: "CloudWatch metrics trigger automated alarms when 5xx latency or error thresholds breach.",
        pillarNote: "Operational Excellence · Instant telemetry trigger.",
        segmentIndex: 3,
      },
      {
        id: "auto-revert",
        label: "Automated Rollback",
        shortRole: "Protect RTO Target",
        category: "edge",
        x: 300,
        y: 232,
        examRule: "CodeDeploy/deployment runners roll back automatically without waiting for manual SSH.",
        pillarNote: "Reliability · Restores healthy traffic immediately.",
        segmentIndex: 3,
      },
      {
        id: "ssm-triage",
        label: "Incident Manager + SSM",
        shortRole: "T+30s Runbook Triage",
        category: "security",
        x: 500,
        y: 155,
        examRule: "Centralizes diagnostics and runs automated remediation steps.",
        pillarNote: "Security & Ops · Auditable automated response.",
        segmentIndex: 4,
      },
      {
        id: "tam-sla",
        label: "Enterprise Support",
        shortRole: "< 5 Min TAM Join",
        category: "economics",
        x: 655,
        y: 155,
        examRule: "Mission-critical SLA guarantees < 5 minute engineering response.",
        pillarNote: "Operational Excellence · Joint incident command.",
        segmentIndex: 5,
      },
    ],
    edges: [
      { id: "e1", from: "autoscaling", to: "cw-alarm", label: "5xx Telemetry", flowType: "telemetry" },
      { id: "e2", from: "cw-alarm", to: "auto-revert", label: "Trigger Revert", flowType: "traffic" },
      { id: "e3", from: "auto-revert", to: "ssm-triage", label: "Open Incident", flowType: "security" },
      { id: "e4", from: "ssm-triage", to: "tam-sla", label: "< 5m Escalation", flowType: "billing" },
    ],
    visualCues: [
      {
        id: "ch6-cue-1",
        label: "T+00s Elastic Scale Out",
        summary: "Auto Scaling adds Multi-AZ compute automatically to handle viral demand.",
        segmentIndices: [0, 1, 2],
        nodeIds: ["autoscaling"],
        edgeIds: ["e1"],
      },
      {
        id: "ch6-cue-2",
        label: "T+12s CloudWatch Rollback",
        summary: "Alarms detect deployment errors and trigger instant Automated Rollback.",
        segmentIndices: [3],
        nodeIds: ["cw-alarm", "auto-revert"],
        edgeIds: ["e1", "e2"],
      },
      {
        id: "ch6-cue-3",
        label: "T+30s Automated Diagnostics",
        summary: "Incident Manager dispatches SSM runbooks while preserving audit trails.",
        segmentIndices: [4],
        nodeIds: ["ssm-triage"],
        edgeIds: ["e3"],
      },
      {
        id: "ch6-cue-4",
        label: "< 5m Enterprise Escalation",
        summary: "Enterprise Support engineers and your TAM join rapidly if hardware faults persist.",
        segmentIndices: [5],
        nodeIds: ["tam-sla"],
        edgeIds: ["e4"],
      },
    ],
    question: {
      prompt:
        "During a Black Friday traffic spike, a faulty deployment pushes error rates up just as Auto Scaling adds capacity. Which combined AWS workflow minimizes customer downtime (RTO) without manual engineer intervention?",
      options: [
        "CloudWatch alarm triggers Automated Rollback to the previous known good state while Auto Scaling handles elastic OpEx load",
        "An engineer manually SSHs into every EC2 instance in one Availability Zone to downgrade packages",
        "Delete the AWS Region and purchase a 3-year Savings Plan before redeploying",
        "Wait for Developer Support business hours to inspect static IAM user keys",
      ],
      correctIndex: 0,
      rationale:
        "Combining elastic Auto Scaling (variable OpEx) with CloudWatch-driven Automated Rollbacks removes human reaction lag and protects the Recovery Time Objective (RTO).",
    },
  },
  {
    id: "blueprint-ch-7",
    number: "07",
    shortTitle: "Compute Spectrum",
    title: "Compute Spectrum: EC2, Containers & Serverless",
    analogy: "Private Vehicles, Modular Railcars & On-Demand Taxis",
    domainTag: "Domain 3 · Cloud Technology & Services (34% Weight)",
    domainId: "cloud-technology",
    pillarId: "performance_efficiency",
    archScenarioId: "serverless-api",
    durationLabel: "~1m 25s",
    durationSeconds: 85,
    summary:
      "Domain 3 carries the largest exam weight (34%). Pick the right compute abstraction along the spectrum from full OS control (EC2) to serverless containers (Fargate) and event-driven functions (AWS Lambda).",
    keyTakeaways: [
      "Amazon EC2 gives full operating-system control, kernel tuning, and long-running stateful flexibility—but you patch the guest OS under Shared Responsibility.",
      "ECS / EKS with AWS Fargate runs Docker containers without managing or patching underlying EC2 worker servers.",
      "AWS Lambda executes event-driven code for up to 15 minutes per invocation, scaling from zero to thousands automatically with pay-per-millisecond billing.",
    ],
    audioScript:
      "Chapter 7 maps the AWS Compute Spectrum across virtual machines, containers, and serverless functions. Start with Amazon EC2 when workloads require custom OS kernels, persistent local state, or legacy software licenses. Move one step higher to Amazon ECS or EKS paired with AWS Fargate to run portable Docker containers without provisioning or patching EC2 host servers. At the serverless edge, API Gateway routes HTTPS requests directly into AWS Lambda functions that run event-driven code up to fifteen minutes per execution. Lambda charges strictly per request and compute millisecond while automatically scaling to zero when idle.",
    diagramTitle: "Compute Abstraction & Operational Overhead Spectrum",
    diagramSubtitle: "Trace how management burden drops from EC2 VMs to Fargate and AWS Lambda.",
    nodes: [
      {
        id: "ec2-vm",
        label: "Amazon EC2",
        shortRole: "Full OS Control",
        category: "compute",
        x: 110,
        y: 155,
        examRule: "Pick EC2 when you need root OS access, custom AMIs, or workloads exceeding 15-minute runtimes.",
        pillarNote: "Shared Responsibility · You manage guest OS patches and security groups.",
        segmentIndex: 1,
      },
      {
        id: "fargate",
        label: "ECS / EKS + Fargate",
        shortRole: "Serverless Containers",
        category: "edge",
        x: 325,
        y: 80,
        examRule: "Fargate removes EC2 node management for ECS and EKS containers.",
        pillarNote: "Operational Excellence · Ideal for long-running containerized microservices.",
        segmentIndex: 2,
      },
      {
        id: "api-gw",
        label: "Amazon API Gateway",
        shortRole: "Serverless Front Door",
        category: "security",
        x: 325,
        y: 230,
        examRule: "Handles REST/WebSocket routing, throttling, and Cognito/IAM authorization before Lambda.",
        pillarNote: "Security & Performance · Absorbs spikes cleanly.",
        segmentIndex: 3,
      },
      {
        id: "lambda",
        label: "AWS Lambda",
        shortRole: "Event-Driven (<=15m)",
        category: "economics",
        x: 590,
        y: 155,
        examRule: "Max timeout is 15 minutes; billed per millisecond and scales from zero automatically.",
        pillarNote: "Cost & Sustainability · Zero idle server spend.",
        segmentIndex: 4,
      },
    ],
    edges: [
      { id: "e1", from: "ec2-vm", to: "fargate", label: "Containerize -> Drop OS Patching", flowType: "telemetry" },
      { id: "e2", from: "ec2-vm", to: "api-gw", label: "Decompose Monolith", flowType: "traffic" },
      { id: "e3", from: "api-gw", to: "lambda", label: "Trigger Event Function", flowType: "traffic" },
      { id: "e4", from: "fargate", to: "lambda", label: "Async Event Offload", flowType: "security" },
    ],
    visualCues: [
      {
        id: "ch7-cue-1",
        label: "EC2 Virtual Servers",
        summary: "Maximum OS customization and long-running state, paired with guest patching responsibility.",
        segmentIndices: [0, 1],
        nodeIds: ["ec2-vm"],
        edgeIds: ["e1"],
      },
      {
        id: "ch7-cue-2",
        label: "Serverless Containers (Fargate)",
        summary: "Run ECS or EKS containers without managing a fleet of EC2 worker nodes.",
        segmentIndices: [2],
        nodeIds: ["fargate"],
        edgeIds: ["e1", "e4"],
      },
      {
        id: "ch7-cue-3",
        label: "API Gateway Entrypoint",
        summary: "Manages authentication, throttling, and routing into serverless compute.",
        segmentIndices: [3],
        nodeIds: ["api-gw"],
        edgeIds: ["e2", "e3"],
      },
      {
        id: "ch7-cue-4",
        label: "AWS Lambda Event Execution",
        summary: "Pay per millisecond up to 15 minutes with instant scale-to-zero efficiency.",
        segmentIndices: [4],
        nodeIds: ["lambda", "api-gw"],
        edgeIds: ["e3"],
      },
    ],
    question: {
      prompt:
        "A startup wants to run portable Docker microservices in Kubernetes without provisioning, scaling, or patching the underlying EC2 worker nodes. Which AWS capability delivers serverless container compute?",
      options: [
        "AWS Fargate with Amazon EKS or ECS",
        "AWS Lambda with a 24-hour continuous container daemon",
        "Amazon EC2 Dedicated Hosts with manual patching",
        "Amazon Lightsail virtual private servers",
      ],
      correctIndex: 0,
      rationale:
        "AWS Fargate is a serverless compute engine for containers on ECS and EKS that eliminates managing underlying EC2 instances.",
    },
  },
  {
    id: "blueprint-ch-8",
    number: "08",
    shortTitle: "Storage Lifecycle",
    title: "Storage & Data Lifecycle: Object, Block, File & Glacier",
    analogy: "Warehouse Vaults, Attached Drives & Deep Cold Archives",
    domainTag: "Domain 3 & 4 · Storage Classes & FinOps",
    domainId: "cloud-technology",
    pillarId: "cost_optimization",
    archScenarioId: "cloudfront-s3",
    durationLabel: "~1m 25s",
    durationSeconds: 85,
    summary:
      "Never confuse S3 Object Storage, EBS Block Storage, and EFS Shared File Systems. Automate S3 Lifecycle policies to transition aging objects automatically into cheaper Infrequent Access and Glacier tiers.",
    keyTakeaways: [
      "Amazon EBS provides high-performance block volumes attached to a single EC2 instance inside one Availability Zone; Amazon EFS mounts as a shared Linux NFS file system across multiple AZs.",
      "Amazon S3 delivers 11 nines (99.999999999%) durability across multiple AZs for unlimited objects accessed via HTTPS.",
      "S3 Intelligent-Tiering automatically moves objects with unpredictable access patterns between frequent and infrequent tiers without retrieval fees.",
    ],
    audioScript:
      "Chapter 8 masters AWS Storage types and automated S3 Lifecycle savings. Attach Amazon EBS block volumes when a single EC2 instance needs fast boot drives or transactional database disk storage inside one AZ. Choose Amazon EFS when hundreds of Linux instances across multiple AZs must mount one shared file system concurrently. For durable web objects, backups, and data lakes with eleven nines durability, use Amazon S3. Enable S3 Intelligent-Tiering when access frequency changes unpredictably, or configure S3 Lifecycle rules to transition aging files from Standard to Standard-IA and finally into Glacier Deep Archive for pennies per terabyte.",
    diagramTitle: "EBS vs. EFS vs. S3 Lifecycle Tiering Flow",
    diagramSubtitle: "Inspect block, shared file, and automated cold archive storage transitions.",
    nodes: [
      {
        id: "ebs-block",
        label: "Amazon EBS",
        shortRole: "Block · Single AZ",
        category: "compute",
        x: 110,
        y: 80,
        examRule: "Block storage locked to one AZ and typically mounted to one EC2 instance at a time.",
        pillarNote: "Performance · Snapshot backups go automatically to Amazon S3.",
        segmentIndex: 1,
      },
      {
        id: "efs-file",
        label: "Amazon EFS",
        shortRole: "Shared NFS · Multi-AZ",
        category: "storage",
        x: 110,
        y: 230,
        examRule: "Elastic shared POSIX/Linux file system accessible concurrently by thousands of EC2/containers.",
        pillarNote: "Reliability · Scales storage up and down automatically.",
        segmentIndex: 2,
      },
      {
        id: "s3-standard",
        label: "S3 Standard / Intel-Tier",
        shortRole: "11 9s Object Store",
        category: "edge",
        x: 375,
        y: 155,
        examRule: "S3 Intelligent-Tiering optimizes cost automatically when object access patterns are unknown.",
        pillarNote: "Durability · Replicated across >= 3 AZs automatically.",
        segmentIndex: 3,
      },
      {
        id: "glacier-archive",
        label: "S3 Glacier Deep Archive",
        shortRole: "7–10 Yr Compliance Vault",
        category: "economics",
        x: 615,
        y: 155,
        examRule: "Lowest-cost AWS storage class (~12–48 hr retrieval) for long-term regulatory archives.",
        pillarNote: "Cost & Sustainability · Cuts cold storage bills dramatically.",
        segmentIndex: 4,
      },
    ],
    edges: [
      { id: "e1", from: "ebs-block", to: "s3-standard", label: "EBS Snapshots", flowType: "telemetry" },
      { id: "e2", from: "efs-file", to: "s3-standard", label: "Shared Media Export", flowType: "traffic" },
      { id: "e3", from: "s3-standard", to: "glacier-archive", label: "30d IA -> 180d Deep Archive", flowType: "billing" },
    ],
    visualCues: [
      {
        id: "ch8-cue-1",
        label: "EBS Single-AZ Block Volumes",
        summary: "Fast EC2 boot & transactional disk volumes scoped to one Availability Zone.",
        segmentIndices: [0, 1],
        nodeIds: ["ebs-block"],
        edgeIds: ["e1"],
      },
      {
        id: "ch8-cue-2",
        label: "EFS Multi-AZ Shared Files",
        summary: "Mount one elastic NFS file system simultaneously across fleets in multiple AZs.",
        segmentIndices: [2],
        nodeIds: ["efs-file"],
        edgeIds: ["e2"],
      },
      {
        id: "ch8-cue-3",
        label: "S3 11-Nines Object & Intelligent-Tiering",
        summary: "Store unlimited objects and automate unknown access pattern cost optimization.",
        segmentIndices: [3],
        nodeIds: ["s3-standard"],
        edgeIds: ["e1", "e3"],
      },
      {
        id: "ch8-cue-4",
        label: "Glacier Deep Archive Lifecycle",
        summary: "Lifecycle policies transition cold audit records to Glacier Deep Archive for pennies.",
        segmentIndices: [4],
        nodeIds: ["glacier-archive", "s3-standard"],
        edgeIds: ["e3"],
      },
    ],
    question: {
      prompt:
        "A genomics lab stores petabytes of datasets in Amazon S3 whose access frequency varies wildly and unpredictably from week to week. Which S3 storage class automatically saves money without retrieval fees?",
      options: [
        "Amazon S3 Intelligent-Tiering",
        "Amazon S3 Glacier Deep Archive",
        "Amazon EBS gp3 snapshots",
        "Amazon EFS One Zone",
      ],
      correctIndex: 0,
      rationale:
        "S3 Intelligent-Tiering monitors object access patterns and moves data automatically between frequent and infrequent tiers without retrieval charges.",
    },
  },
  {
    id: "blueprint-ch-9",
    number: "09",
    shortTitle: "VPC & Edge",
    title: "VPC Networking & Edge Delivery: Private by Default",
    analogy: "Gated Perimeter Lobby, Armored Corridor & Private Tunnel",
    domainTag: "Domain 2 & 3 · VPC Subnets, Endpoints & CDN",
    domainId: "security-compliance",
    pillarId: "security",
    archScenarioId: "3-tier-vpc",
    durationLabel: "~1m 30s",
    durationSeconds: 90,
    summary:
      "Master how packets move safely from the public internet through Route 53 and CloudFront into Public Load Balancers, Private EC2 Subnets, NAT Gateways, and private AWS Gateway Endpoints.",
    keyTakeaways: [
      "Public Subnets route outbound traffic through an Internet Gateway (IGW) and host Application Load Balancers or NAT Gateways.",
      "Private Subnets have zero direct public IPs; instances initiate outbound patches via a NAT Gateway without exposing inbound ports.",
      "Gateway VPC Endpoints (free for S3 and DynamoDB) route traffic privately over the AWS backbone—eliminating NAT Gateway data processing charges.",
    ],
    audioScript:
      "Chapter 9 traces secure VPC networking and edge delivery from browser to database. Users resolve DNS via Amazon Route 53 and hit CloudFront Edge Locations shielded by AWS WAF before traffic ever enters your VPC. Public subnets connect through an Internet Gateway and host only entrypoints like an Application Load Balancer or NAT Gateway. Application servers and databases sit isolated inside Private Subnets with zero direct internet exposure. When private instances download patches, traffic routes outbound through the NAT Gateway. Better yet, accessing Amazon S3 or DynamoDB uses a free Gateway VPC Endpoint directly across the private AWS network.",
    diagramTitle: "Defense-in-Depth VPC Routing & Private Endpoints",
    diagramSubtitle: "Follow public edge traffic versus private S3/DynamoDB backbone shortcuts.",
    nodes: [
      {
        id: "r53-cf",
        label: "Route 53 + CloudFront + WAF",
        shortRole: "Global Edge Shield",
        category: "edge",
        x: 95,
        y: 155,
        examRule: "CloudFront OAC keeps S3 origins private while WAF blocks SQLi/XSS at the edge.",
        pillarNote: "Security & Performance · Edge caching + DDoS absorption.",
        segmentIndex: 1,
      },
      {
        id: "public-alb",
        label: "Public Subnet (ALB + IGW)",
        shortRole: "DMZ Entry Layer",
        category: "security",
        x: 280,
        y: 80,
        examRule: "Subnets become 'public' only when their Route Table targets an Internet Gateway (IGW).",
        pillarNote: "Reliability · ALB balances traffic across multiple AZs.",
        segmentIndex: 2,
      },
      {
        id: "private-app",
        label: "Private Subnet (App + DB)",
        shortRole: "Zero Public IPs",
        category: "compute",
        x: 455,
        y: 155,
        examRule: "Security Groups are stateful firewalls (return traffic auto-allowed); NACLs are stateless subnet rules.",
        pillarNote: "Security · Isolates compute & RDS databases from direct internet.",
        segmentIndex: 3,
      },
      {
        id: "nat-gw",
        label: "NAT Gateway",
        shortRole: "Outbound Patch Egress",
        category: "governance",
        x: 280,
        y: 235,
        examRule: "Allows private instances outbound internet access while blocking unsolicited inbound connections.",
        pillarNote: "Cost Note · Charges per hour + per GB processed.",
        segmentIndex: 4,
      },
      {
        id: "vpc-endpoint",
        label: "Gateway VPC Endpoint",
        shortRole: "Free Private S3/DDB",
        category: "economics",
        x: 640,
        y: 155,
        examRule: "Gateway Endpoints are completely free for S3 and DynamoDB and avoid public internet/NAT costs.",
        pillarNote: "Security + Cost · Keeps AWS data transfers internal.",
        segmentIndex: 5,
      },
    ],
    edges: [
      { id: "e1", from: "r53-cf", to: "public-alb", label: "Filtered HTTPS", flowType: "traffic" },
      { id: "e2", from: "public-alb", to: "private-app", label: "Private SG Hop", flowType: "security" },
      { id: "e3", from: "private-app", to: "nat-gw", label: "Outbound OS Updates", flowType: "telemetry" },
      { id: "e4", from: "private-app", to: "vpc-endpoint", label: "Private AWS Backbone", flowType: "billing" },
    ],
    visualCues: [
      {
        id: "ch9-cue-1",
        label: "Edge DNS, CloudFront & WAF",
        summary: "Requests hit Route 53 and CloudFront Edge caches shielded by AWS WAF.",
        segmentIndices: [0, 1],
        nodeIds: ["r53-cf"],
        edgeIds: ["e1"],
      },
      {
        id: "ch9-cue-2",
        label: "Public Subnet ALB & IGW",
        summary: "Traffic enters the VPC via the Internet Gateway into the Application Load Balancer.",
        segmentIndices: [2],
        nodeIds: ["public-alb"],
        edgeIds: ["e1", "e2"],
      },
      {
        id: "ch9-cue-3",
        label: "Isolated Private Subnets",
        summary: "App servers and databases run in private subnets with no public IPs.",
        segmentIndices: [3],
        nodeIds: ["private-app"],
        edgeIds: ["e2"],
      },
      {
        id: "ch9-cue-4",
        label: "NAT Gateway Outbound Egress",
        summary: "NAT Gateways allow private instances outbound patch access while blocking inbound traffic.",
        segmentIndices: [4],
        nodeIds: ["nat-gw"],
        edgeIds: ["e3"],
      },
      {
        id: "ch9-cue-5",
        label: "Free Gateway VPC Endpoint",
        summary: "Gateway Endpoints route S3 and DynamoDB traffic privately over the AWS backbone at zero hourly cost.",
        segmentIndices: [5],
        nodeIds: ["vpc-endpoint", "private-app"],
        edgeIds: ["e4"],
      },
    ],
    question: {
      prompt:
        "Private subnet EC2 workers transfer terabytes of backups daily to Amazon S3. Currently traffic exits through a paid NAT Gateway. Which change keeps traffic private on the AWS backbone while eliminating NAT data-processing fees?",
      options: [
        "Attach a Gateway VPC Endpoint for Amazon S3 to the private subnet route table",
        "Move the EC2 workers into a public subnet with public IPv4 addresses",
        "Replace Amazon S3 with an Internet Gateway",
        "Disable Security Groups on the private subnet",
      ],
      correctIndex: 0,
      rationale:
        "Gateway VPC Endpoints support Amazon S3 and DynamoDB at zero cost and route traffic strictly inside the private AWS network.",
    },
  },
  {
    id: "blueprint-ch-10",
    number: "10",
    shortTitle: "Governance & Audit",
    title: "Observability & Cloud Governance: Total Accountability",
    analogy: "Flight Recorder, Building Inspector & Cost Auditor",
    domainTag: "Domain 2 & 4 · Audit, Compliance & Optimization",
    domainId: "security-compliance",
    pillarId: "operational_excellence",
    archScenarioId: "cloudfront-s3",
    durationLabel: "~1m 20s",
    durationSeconds: 80,
    summary:
      "Exams constantly test the boundary between CloudWatch (performance metrics), CloudTrail (who called which API), AWS Config (resource configuration compliance history), and AWS Trusted Advisor (real-time best-practice checks).",
    keyTakeaways: [
      "CloudWatch monitors performance metrics, logs, and operational alarms (CPU, latency, HTTP 5xx).",
      "AWS CloudTrail records every IAM API call—answering 'who deleted that S3 bucket or stopped that EC2 instance and from what IP?'",
      "AWS Config tracks resource configuration snapshots over time and evaluates compliance rules; Trusted Advisor audits Cost, Performance, Security, Fault Tolerance, and Service Limits.",
    ],
    audioScript:
      "Chapter 10 clarifies AWS observability, auditing, and cloud governance tools that exam questions love to confuse. Use Amazon CloudWatch to track performance metrics like CPU utilization, log streams, and latency alarms. Use AWS CloudTrail as your immutable API flight recorder to answer who made an API call, when it happened, and from which source IP address. Use AWS Config to record resource configuration drift over time and verify compliance rules like S3 encryption. Finally, consult AWS Trusted Advisor for automated best-practice guidance across cost optimization, security, fault tolerance, performance, and service quotas.",
    diagramTitle: "Observability & Governance Separation of Concerns",
    diagramSubtitle: "Match metrics, API audit logs, configuration drift, and best-practice advisors.",
    nodes: [
      {
        id: "cw-metrics",
        label: "Amazon CloudWatch",
        shortRole: "Metrics, Logs & Alarms",
        category: "compute",
        x: 110,
        y: 80,
        examRule: "Answers: 'Is CPU high or are HTTP 5xx errors spiking right now?'",
        pillarNote: "Performance & Ops · Drives Auto Scaling and alarms.",
        segmentIndex: 1,
      },
      {
        id: "cloudtrail",
        label: "AWS CloudTrail",
        shortRole: "Who Did What API Call",
        category: "security",
        x: 110,
        y: 230,
        examRule: "Answers: 'Who terminated an EC2 instance or altered an IAM policy?' Enabled by default.",
        pillarNote: "Security & Audit · Logs Management Console, CLI, and SDK calls.",
        segmentIndex: 2,
      },
      {
        id: "aws-config",
        label: "AWS Config",
        shortRole: "Resource State History",
        category: "governance",
        x: 375,
        y: 155,
        examRule: "Answers: 'Was this Security Group compliant or public yesterday at 2 PM?'",
        pillarNote: "Security & Governance · Evaluates compliance rules continuously.",
        segmentIndex: 3,
      },
      {
        id: "trusted-advisor",
        label: "AWS Trusted Advisor",
        shortRole: "5-Category Optimizer",
        category: "economics",
        x: 615,
        y: 155,
        examRule: "Audits Cost, Performance, Security, Fault Tolerance, and Service Quotas (full checks need Business+).",
        pillarNote: "Cost & Security · Flags idle instances and open S3/SSH ports.",
        segmentIndex: 4,
      },
    ],
    edges: [
      { id: "e1", from: "cw-metrics", to: "aws-config", label: "Runtime Health", flowType: "telemetry" },
      { id: "e2", from: "cloudtrail", to: "aws-config", label: "API Mutates Resource", flowType: "security" },
      { id: "e3", from: "aws-config", to: "trusted-advisor", label: "Compliance & Idle Checks", flowType: "billing" },
    ],
    visualCues: [
      {
        id: "ch10-cue-1",
        label: "CloudWatch Metrics & Alarms",
        summary: "Monitors CPU, memory logs, latency metrics, and threshold alarms in real time.",
        segmentIndices: [0, 1],
        nodeIds: ["cw-metrics"],
        edgeIds: ["e1"],
      },
      {
        id: "ch10-cue-2",
        label: "CloudTrail API Accountability",
        summary: "Captures every Console, CLI, and SDK API call to prove who changed what.",
        segmentIndices: [2],
        nodeIds: ["cloudtrail"],
        edgeIds: ["e2"],
      },
      {
        id: "ch10-cue-3",
        label: "AWS Config Compliance History",
        summary: "Evaluates resource settings over time to catch unencrypted or non-compliant drift.",
        segmentIndices: [3],
        nodeIds: ["aws-config"],
        edgeIds: ["e1", "e2"],
      },
      {
        id: "ch10-cue-4",
        label: "Trusted Advisor 5-Pillar Checks",
        summary: "Recommends cost savings, security hardening, fault tolerance, performance, and quota alerts.",
        segmentIndices: [4],
        nodeIds: ["trusted-advisor"],
        edgeIds: ["e3"],
      },
    ],
    question: {
      prompt:
        "A security auditor needs to determine which IAM user terminated a production EC2 instance yesterday and which IP address they called the API from. Which AWS service provides that audit trail?",
      options: [
        "AWS CloudTrail",
        "Amazon CloudWatch Metrics",
        "AWS Trusted Advisor",
        "Amazon Inspector",
      ],
      correctIndex: 0,
      rationale:
        "AWS CloudTrail logs every API action across Console, CLI, and SDKs—recording identity, timestamp, and source IP.",
    },
  },
];

export const BLUEPRINT_QUESTS: BlueprintQuestDefinition[] = [
  {
    id: "quest-gap-sprint",
    title: "Gap-Fix Playlist Sprint",
    description: "Listen to or master 2 chapters from today's Adaptive Weak-Spot Playlist.",
    xpReward: 100,
    crateRarity: "rare",
    targetCount: 2,
  },
  {
    id: "quest-visual-sync",
    title: "Visual Topology Explorer",
    description: "Inspect 5 AWS architecture nodes across the live blueprint diagrams.",
    xpReward: 75,
    targetCount: 5,
  },
  {
    id: "quest-skyscraper-master",
    title: "Skyscraper Master Architect",
    description: "Pass mastery checkpoints across at least 6 of the 10 Blueprint chapters.",
    xpReward: 180,
    crateRarity: "epic",
    targetCount: 6,
  },
];

const PILLAR_TO_BLUEPRINT_PRIORITY: Record<AwsPillarId, string[]> = {
  security: ["blueprint-ch-3", "blueprint-ch-9", "blueprint-ch-10"],
  reliability: ["blueprint-ch-2", "blueprint-ch-1", "blueprint-ch-6"],
  cost_optimization: ["blueprint-ch-5", "blueprint-ch-8", "blueprint-ch-4"],
  performance_efficiency: ["blueprint-ch-7", "blueprint-ch-1", "blueprint-ch-9"],
  operational_excellence: ["blueprint-ch-10", "blueprint-ch-4", "blueprint-ch-2"],
  sustainability: ["blueprint-ch-8", "blueprint-ch-7", "blueprint-ch-5"],
};

export function buildAdaptiveBlueprintPlaylist(params: {
  readinessReport?: ExamConfidenceReport;
  completedIds: string[];
  listenedLessonIds: string[];
  weakConcepts?: string[];
}): AdaptiveBlueprintPlaylist {
  const { readinessReport, completedIds, listenedLessonIds, weakConcepts = [] } = params;
  const weakestPillarId = (readinessReport?.weakestPillar?.id as AwsPillarId) || "security";
  const weakestPillarLabel = readinessReport?.weakestPillar?.name || "Security";
  const weakestDomainId = readinessReport?.weakestDomain?.domainId || "security-compliance";
  const targetScorePct =
    typeof readinessReport?.weakestPillar?.score === "number"
      ? readinessReport.weakestPillar.score
      : typeof readinessReport?.weakestDomain?.score === "number"
      ? readinessReport.weakestDomain.score
      : null;

  const preferredOrder = PILLAR_TO_BLUEPRINT_PRIORITY[weakestPillarId] || [
    "blueprint-ch-3",
    "blueprint-ch-9",
    "blueprint-ch-10",
  ];

  const normalizedConcepts = weakConcepts.map((c) => c.toLowerCase());

  const scored = BLUEPRINT_CHAPTERS.map((ch, idx) => {
    let score = 0;
    const prefIdx = preferredOrder.indexOf(ch.id);
    if (prefIdx >= 0) score += 60 - prefIdx * 12;
    if (ch.pillarId === weakestPillarId) score += 35;
    if (ch.domainId === weakestDomainId) score += 25;
    if (!completedIds.includes(ch.id)) score += 30;
    if (!listenedLessonIds.includes(ch.id)) score += 15;

    const chapterText = `${ch.title} ${ch.summary} ${ch.keyTakeaways.join(" ")}`.toLowerCase();
    if (normalizedConcepts.some((wc) => wc.length >= 3 && chapterText.includes(wc))) {
      score += 20;
    }

    return { ch, score, idx };
  }).sort((a, b) => (b.score !== a.score ? b.score - a.score : a.idx - b.idx));

  const selected = scored.slice(0, 3).map((s) => s.ch);
  const completedCount = selected.filter((c) => completedIds.includes(c.id)).length;
  const totalSec = selected.reduce((sum, c) => sum + c.durationSeconds, 0);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;

  return {
    id: `adaptive-playlist-${weakestPillarId}`,
    targetTitle: `${weakestPillarLabel} Gap-Fix Playlist`,
    targetReason:
      targetScorePct !== null
        ? `Prioritized for your ${weakestPillarLabel} score (${targetScorePct}%) and unmastered checkpoints.`
        : `Curated around high-weight ${weakestPillarLabel} scenarios and unmastered blueprint checks.`,
    targetPillarLabel: weakestPillarLabel,
    targetScorePct,
    chapters: selected,
    completedCount,
    totalDurationLabel: `${mins}m ${String(secs).padStart(2, "0")}s`,
  };
}

export function evaluateBlueprintQuests(params: {
  playlist: AdaptiveBlueprintPlaylist;
  completedIds: string[];
  listenedLessonIds: string[];
  exploredNodeIds: string[];
  claimedQuestIds: string[];
}): EvaluatedBlueprintQuest[] {
  const { playlist, completedIds, listenedLessonIds, exploredNodeIds, claimedQuestIds } = params;

  const playlistProgressCount = playlist.chapters.filter(
    (ch) => completedIds.includes(ch.id) || listenedLessonIds.includes(ch.id)
  ).length;

  return BLUEPRINT_QUESTS.map((q) => {
    let currentCount = 0;
    if (q.id === "quest-gap-sprint") {
      currentCount = Math.min(q.targetCount, playlistProgressCount);
    } else if (q.id === "quest-visual-sync") {
      currentCount = Math.min(q.targetCount, exploredNodeIds.length);
    } else if (q.id === "quest-skyscraper-master") {
      currentCount = Math.min(q.targetCount, completedIds.length);
    }
    const isClaimed = claimedQuestIds.includes(q.id);
    const isEligible = currentCount >= q.targetCount && !isClaimed;

    return {
      ...q,
      currentCount,
      isEligible,
      isClaimed,
    };
  });
}
