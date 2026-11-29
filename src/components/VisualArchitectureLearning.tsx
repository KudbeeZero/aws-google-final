import React, { useState, useEffect, useCallback, useMemo } from "react";
import { motion } from "motion/react";
import {
  Layers,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Zap,
  Globe,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Compass,
  Award,
  Volume2,
  VolumeX,
  Headphones,
  Bot,
  BookOpen,
  Activity,
  Sparkles,
  Loader2,
  ArrowRight,
  Sliders,
} from "lucide-react";
import { User } from "firebase/auth";
import { useAudioLesson } from "../contexts/AudioLessonContext";
import { useAgentWorkforce } from "../contexts/AgentWorkforceContext";
import {
  ArchitectureCritiqueResult,
  ArchitectureProgressRecord,
  ProfessorDrillIntent,
} from "../types/studyLoop";
import {
  getArchitectureProgressFromFirestore,
  syncArchitectureProgressToFirestore,
} from "../lib/firebase";
import { addXP } from "../services/gamificationService";
import { triggerHaptic } from "../utils/haptics";

type FaultType = "nominal" | "az_outage" | "traffic_spike" | "public_leak";

interface GuardrailToggle {
  id: string;
  label: string;
  mitigates: FaultType[];
  pillarHint: string;
}

interface ArchitectureNode {
  id: string;
  name: string;
  category: "compute" | "storage" | "database" | "networking" | "security";
  shortRole: string;
  description: string;
  examTip: string;
  securityPillar: string;
  costPillar: string;
  performancePillar: string;
  vulnerableTo?: FaultType[];
  mitigatedBy?: string;
}

interface ArchitectureScenario {
  id: string;
  title: string;
  subtitle: string;
  trackLabel: string;
  blueprintChapterId: string;
  blueprintChapterTitle: string;
  description: string;
  guardrails: GuardrailToggle[];
  defaultGuardrails: string[];
  nodes: ArchitectureNode[];
  challenge: {
    question: string;
    options: { id: string; text: string; correct: boolean; explanation: string }[];
  };
}

const FAULT_MODES: Array<{
  id: FaultType;
  label: string;
  summary: string;
}> = [
  { id: "nominal", label: "Nominal Traffic", summary: "Steady-state production routing across healthy Availability Zones." },
  { id: "az_outage", label: "AZ-1 Power Outage", summary: "Simulates total loss of Primary Availability Zone compute and DB nodes." },
  { id: "traffic_spike", label: "10x Flash Surge", summary: "Simulates sudden viral burst traffic hammering edge and compute tiers." },
  { id: "public_leak", label: "Origin Exposure", summary: "Simulates direct origin bucket/HTTP probing bypassing edge rules." },
];

const ARCHITECTURE_SCENARIOS: ArchitectureScenario[] = [
  {
    id: "3-tier-vpc",
    title: "Highly Available 3-Tier Web Application VPC",
    subtitle: "Route 53, Application Load Balancer, Private EC2 Auto Scaling & Multi-AZ RDS",
    trackLabel: "SAA-C03 / CLF-C02 Core",
    blueprintChapterId: "blueprint-ch-2",
    blueprintChapterTitle: "Well-Architected Framework: Raising the Structural Pillars",
    description:
      "Production topology engineered for cross-AZ fault isolation. Client traffic resolves via Route 53, enters public subnets at the ALB, reaches private EC2 Auto Scaling instances, and persists transactional writes to Multi-AZ RDS.",
    guardrails: [
      { id: "multi_az", label: "RDS Multi-AZ Standby", mitigates: ["az_outage"], pillarHint: "Reliability" },
      { id: "auto_scaling", label: "EC2 Auto Scaling + ALB", mitigates: ["traffic_spike", "az_outage"], pillarHint: "Performance Efficiency" },
      { id: "waf_sg", label: "AWS WAF + Private Subnets", mitigates: ["public_leak"], pillarHint: "Security" },
      { id: "nat_gw", label: "NAT Gateway Egress", mitigates: ["az_outage"], pillarHint: "Operational Excellence" },
    ],
    defaultGuardrails: ["multi_az", "auto_scaling"],
    nodes: [
      {
        id: "r53",
        name: "Amazon Route 53",
        category: "networking",
        shortRole: "Global Edge DNS",
        description: "Global DNS service routing user requests with latency-based and automated health-check failover policies.",
        examTip: "Route 53 operates globally at Edge locations with a 100% availability SLA.",
        securityPillar: "Supports DNSSEC signing and integrates with AWS Shield Standard.",
        costPillar: "Priced per hosted zone and per million DNS queries.",
        performancePillar: "Anycast routing answers DNS lookups globally in under 30ms.",
      },
      {
        id: "alb",
        name: "Application Load Balancer",
        category: "networking",
        shortRole: "Layer-7 Ingress",
        description: "Distributes HTTP/HTTPS requests across healthy targets in multiple Availability Zones using path and host routing.",
        examTip: "Layer 7 HTTP/HTTPS load balancing with native AWS WAF and ACM TLS termination.",
        securityPillar: "Terminates TLS certificates and blocks SQLi/XSS when paired with AWS WAF.",
        costPillar: "Billed per ALB-hour plus Load Balancer Capacity Units (LCUs).",
        performancePillar: "Automatically scales across AZs during sudden traffic surges.",
        vulnerableTo: ["traffic_spike", "public_leak"],
        mitigatedBy: "waf_sg",
      },
      {
        id: "ec2-app",
        name: "EC2 Auto Scaling (Private)",
        category: "compute",
        shortRole: "Elastic App Tier",
        description: "Private-subnet compute fleet scaled horizontally across multiple AZs without exposing direct public IP addresses.",
        examTip: "Private subnets rely on NAT Gateways for outbound patching; Security Groups filter inbound ALB traffic.",
        securityPillar: "Stateful Security Groups permit ingress strictly from the ALB security group.",
        costPillar: "Combine Savings Plans for baseline capacity with Auto Scaling for peaks.",
        performancePillar: "Target tracking policies add instances before CPU saturation hits.",
        vulnerableTo: ["az_outage", "traffic_spike"],
        mitigatedBy: "auto_scaling",
      },
      {
        id: "rds-multi-az",
        name: "Amazon RDS Multi-AZ",
        category: "database",
        shortRole: "Synchronous Standby",
        description: "Managed relational database maintaining a synchronous standby replica in a secondary AZ for automatic DNS failover.",
        examTip: "Multi-AZ is strictly for High Availability (failover); Read Replicas scale read performance.",
        securityPillar: "Encrypted at rest via AWS KMS and in transit using TLS.",
        costPillar: "Standby replica doubles compute/storage cost in exchange for 60-120s automated failover.",
        performancePillar: "Synchronous replication prevents data loss during an AZ outage.",
        vulnerableTo: ["az_outage"],
        mitigatedBy: "multi_az",
      },
    ],
    challenge: {
      question:
        "If Availability Zone 1 hosting the primary RDS Multi-AZ database suffers a sudden power loss, what happens automatically?",
      options: [
        {
          id: "a",
          text: "Database operations halt permanently until an administrator manually restores an S3 snapshot.",
          correct: false,
          explanation: "Incorrect. Multi-AZ eliminates manual intervention for single-AZ outages.",
        },
        {
          id: "b",
          text: "RDS automatically promotes the synchronous standby replica in Availability Zone 2 and updates the endpoint DNS.",
          correct: true,
          explanation: "Correct! Multi-AZ keeps a synchronous standby ready and flips the DNS CNAME automatically in 60–120 seconds.",
        },
        {
          id: "c",
          text: "Traffic shifts to an unmanaged public EC2 instance running local SQLite.",
          correct: false,
          explanation: "Incorrect. RDS manages failover within its isolated Multi-AZ cluster.",
        },
      ],
    },
  },
  {
    id: "serverless-api",
    title: "Serverless Event-Driven API & Queue Pipeline",
    subtitle: "API Gateway, AWS Lambda, Amazon SQS Buffering & DynamoDB",
    trackLabel: "Serverless / CLF-C02 Favorite",
    blueprintChapterId: "blueprint-ch-6",
    blueprintChapterTitle: "Capstone: How Architectural Concepts Work Together",
    description:
      "Zero-server-administration pipeline. Clients call API Gateway, synchronous logic invokes AWS Lambda, asynchronous bursts buffer inside Amazon SQS with Dead-Letter Queues, and DynamoDB delivers single-digit millisecond reads.",
    guardrails: [
      { id: "sqs_dlq", label: "SQS Buffering + DLQ", mitigates: ["traffic_spike", "az_outage"], pillarHint: "Reliability" },
      { id: "prov_conc", label: "Lambda Provisioned Concurrency", mitigates: ["traffic_spike"], pillarHint: "Performance Efficiency" },
      { id: "iam_auth", label: "IAM / Cognito Authorizer", mitigates: ["public_leak"], pillarHint: "Security" },
      { id: "ddb_ondemand", label: "DynamoDB On-Demand + PITR", mitigates: ["az_outage", "traffic_spike"], pillarHint: "Cost Optimization" },
    ],
    defaultGuardrails: ["sqs_dlq", "iam_auth"],
    nodes: [
      {
        id: "apigw",
        name: "Amazon API Gateway",
        category: "networking",
        shortRole: "Managed API Front Door",
        description: "Fully managed API proxy handling throttling, TLS termination, request validation, and caching at any scale.",
        examTip: "Supports REST, HTTP (lower cost/latency), and WebSocket APIs with built-in throttling.",
        securityPillar: "Enforces IAM, Amazon Cognito JWTs, Lambda Authorizers, and AWS WAF.",
        costPillar: "Pure pay-per-request pricing with zero idle server charges.",
        performancePillar: "Optional stage caching absorbs repeated GET queries without hitting Lambda.",
        vulnerableTo: ["public_leak", "traffic_spike"],
        mitigatedBy: "iam_auth",
      },
      {
        id: "lambda",
        name: "AWS Lambda",
        category: "compute",
        shortRole: "Event Compute",
        description: "Runs stateless functions in isolated micro-VMs automatically scaling from zero to thousands of concurrent executions.",
        examTip: "Maximum execution duration is 15 minutes; billed per millisecond and memory tier.",
        securityPillar: "Uses fine-grained IAM execution roles; never embed long-lived credentials.",
        costPillar: "Zero charges when idle; AWS Compute Savings Plans also cover Lambda duration.",
        performancePillar: "Provisioned Concurrency keeps execution environments pre-warmed to prevent cold starts.",
        vulnerableTo: ["traffic_spike"],
        mitigatedBy: "prov_conc",
      },
      {
        id: "sqs",
        name: "Amazon SQS + Dead-Letter Queue",
        category: "storage",
        shortRole: "Decoupling Buffer",
        description: "Fully managed message queue decoupling producers from consumers so bursts never overwhelm downstream databases.",
        examTip: "Standard queues give best-effort ordering & high throughput; FIFO queues enforce strict ordering and exact-once processing.",
        securityPillar: "Supports SSE-KMS encryption and VPC interface endpoints.",
        costPillar: "First 1 million SQS requests per month remain free under the Free Tier.",
        performancePillar: "Absorbs 10x traffic spikes and routes failed payloads to a Dead-Letter Queue for inspection.",
        vulnerableTo: ["traffic_spike", "az_outage"],
        mitigatedBy: "sqs_dlq",
      },
      {
        id: "dynamodb",
        name: "Amazon DynamoDB",
        category: "database",
        shortRole: "NoSQL Key-Value",
        description: "Serverless NoSQL database automatically replicated across three AZs within an AWS Region.",
        examTip: "Use On-Demand capacity for unpredictable spikes; add DAX for microsecond read caching.",
        securityPillar: "Always encrypted at rest; supports fine-grained IAM condition keys per item.",
        costPillar: "Pay per read/write unit; TTL expires stale session records automatically at zero cost.",
        performancePillar: "Delivers single-digit millisecond latency at virtually unlimited concurrency.",
        vulnerableTo: ["traffic_spike"],
        mitigatedBy: "ddb_ondemand",
      },
    ],
    challenge: {
      question:
        "Your serverless API experiences latency spikes during sudden bursts because new Lambda containers must initialize. Which setting resolves cold starts cleanly?",
      options: [
        {
          id: "a",
          text: "Enable Lambda Provisioned Concurrency to keep initialized execution environments warm.",
          correct: true,
          explanation: "Correct! Provisioned Concurrency pre-initializes functions so responses return consistently in double-digit milliseconds.",
        },
        {
          id: "b",
          text: "Raise Lambda memory to 10 GB without enabling concurrency warm-up.",
          correct: false,
          explanation: "Higher memory adds vCPU power during execution, but cold-start runtime initialization can still spike.",
        },
        {
          id: "c",
          text: "Replace API Gateway and Lambda with static unscaled EC2 instances.",
          correct: false,
          explanation: "Incorrect. That reintroduces server administration and sacrifices serverless elasticity.",
        },
      ],
    },
  },
  {
    id: "cloudfront-s3",
    title: "Global Edge Delivery & Private S3 Origin",
    subtitle: "Amazon CloudFront, AWS WAF Edge Firewall & S3 Origin Access Control",
    trackLabel: "CLF-C02 Security & Edge",
    blueprintChapterId: "blueprint-ch-3",
    blueprintChapterTitle: "Security & Incidents: Installing the Security System",
    description:
      "Accelerates web assets globally across hundreds of AWS Edge locations while keeping the S3 origin bucket strictly private via Origin Access Control (OAC) and filtering malicious requests at the edge with AWS WAF.",
    guardrails: [
      { id: "oac_waf", label: "S3 Origin Access Control (OAC)", mitigates: ["public_leak"], pillarHint: "Security" },
      { id: "waf_edge", label: "AWS WAF + Shield Standard", mitigates: ["public_leak", "traffic_spike"], pillarHint: "Security" },
      { id: "edge_cache", label: "CloudFront Edge Caching", mitigates: ["traffic_spike"], pillarHint: "Performance Efficiency" },
      { id: "s3_crr", label: "S3 Versioning + Cross-Region Repl.", mitigates: ["az_outage"], pillarHint: "Reliability" },
    ],
    defaultGuardrails: ["oac_waf", "edge_cache"],
    nodes: [
      {
        id: "cf",
        name: "Amazon CloudFront",
        category: "networking",
        shortRole: "Global Edge CDN",
        description: "Global Content Delivery Network caching static and dynamic assets across Edge PoPs close to end users.",
        examTip: "Reduces S3 origin load, accelerates global TTFB, and lowers outbound data transfer rates.",
        securityPillar: "Integrates directly with AWS Shield Standard, WAF, and HTTPS enforcement.",
        costPillar: "Data transfer out via CloudFront is frequently cheaper than direct EC2/S3 egress.",
        performancePillar: "Cuts global asset round-trip times from ~200ms down to under 15ms on cache hits.",
        vulnerableTo: ["traffic_spike"],
        mitigatedBy: "edge_cache",
      },
      {
        id: "waf",
        name: "AWS WAF",
        category: "security",
        shortRole: "Layer-7 Web Firewall",
        description: "Inspects incoming HTTP/HTTPS requests at the edge to block SQL injection, XSS, bots, and IP floods.",
        examTip: "Know the difference: WAF filters Layer-7 HTTP payloads; Shield protects against Layer 3/4/7 DDoS floods.",
        securityPillar: "Managed rule groups block OWASP Top 10 attacks before traffic reaches origins.",
        costPillar: "Billed per Web ACL, rules configured, and millions of inspected requests.",
        performancePillar: "Drops malicious bots at Edge locations so origin compute pays zero cost.",
        vulnerableTo: ["public_leak", "traffic_spike"],
        mitigatedBy: "waf_edge",
      },
      {
        id: "s3-bucket",
        name: "Amazon S3 (Private Origin)",
        category: "storage",
        shortRole: "11-Nines Object Store",
        description: "Durable object storage enforcing Block Public Access so only signed CloudFront OAC requests can read objects.",
        examTip: "S3 delivers 99.999999999% (11 nines) durability automatically across >=3 AZs inside a Region.",
        securityPillar: "Keep S3 Block Public Access ON and enforce bucket policy trusting only CloudFront OAC.",
        costPillar: "Pair Intelligent-Tiering or Lifecycle transitions to Glacier for infrequent objects.",
        performancePillar: "Handles thousands of parallel GET/PUT requests per prefix.",
        vulnerableTo: ["public_leak", "az_outage"],
        mitigatedBy: "oac_waf",
      },
    ],
    challenge: {
      question:
        "How do you guarantee users cannot bypass CloudFront and download objects directly from the backing S3 bucket URL?",
      options: [
        {
          id: "a",
          text: "Enable public read access on S3 but hide the bucket URL in minified JavaScript.",
          correct: false,
          explanation: "Incorrect. Security through obscurity fails immediately—bucket URLs are trivial to inspect.",
        },
        {
          id: "b",
          text: "Enable S3 Block Public Access and configure CloudFront Origin Access Control (OAC) on the bucket policy.",
          correct: true,
          explanation: "Correct! OAC signs CloudFront requests to S3 while keeping direct public S3 access completely blocked.",
        },
        {
          id: "c",
          text: "Embed IAM User access keys inside the browser frontend to sign S3 GET calls.",
          correct: false,
          explanation: "Dangerous anti-pattern! Never expose IAM secret credentials in client-side code.",
        },
      ],
    },
  },
];

interface VisualArchitectureLearningProps {
  user?: User | null;
  certTrack?: "CLF-C02" | "SAA-C03";
  initialScenarioId?: string;
  onOpenBlueprintChapter?: (chapterId: string) => void;
  onLaunchProfessorDrill?: (intent: Omit<ProfessorDrillIntent, "id" | "createdAt">) => void;
  onNavigateToTab?: (tabKey: string) => void;
}

const ARCH_STORAGE_KEY = "aws_arch_sandbox_progress_v1";

export const VisualArchitectureLearning: React.FC<VisualArchitectureLearningProps> = ({
  user,
  certTrack = "CLF-C02",
  initialScenarioId,
  onOpenBlueprintChapter,
  onLaunchProfessorDrill,
}) => {
  const { playLesson, currentLesson, isPlaying: isGlobalPlaying } = useAudioLesson();
  const { dispatchStudyEvent } = useAgentWorkforce();

  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(
    initialScenarioId && ARCHITECTURE_SCENARIOS.some((s) => s.id === initialScenarioId)
      ? initialScenarioId
      : ARCHITECTURE_SCENARIOS[0].id
  );
  const currentScenario = useMemo(
    () => ARCHITECTURE_SCENARIOS.find((s) => s.id === selectedScenarioId) || ARCHITECTURE_SCENARIOS[0],
    [selectedScenarioId]
  );

  const [selectedNode, setSelectedNode] = useState<ArchitectureNode>(currentScenario.nodes[0]);
  const [activeFault, setActiveFault] = useState<FaultType>("nominal");
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const [showExplanation, setShowExplanation] = useState<boolean>(false);

  const [progressByScenario, setProgressByScenario] = useState<Record<string, ArchitectureProgressRecord>>(() => {
    try {
      const saved = localStorage.getItem(ARCH_STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch {}
    return {};
  });

  const [critique, setCritique] = useState<ArchitectureCritiqueResult | null>(null);
  const [critiqueLoading, setCritiqueLoading] = useState<boolean>(false);
  const [critiqueError, setCritiqueError] = useState<string | null>(null);

  // Sync from deep link prop if user navigated from Blueprint Lesson
  useEffect(() => {
    if (initialScenarioId && ARCHITECTURE_SCENARIOS.some((s) => s.id === initialScenarioId)) {
      const target = ARCHITECTURE_SCENARIOS.find((s) => s.id === initialScenarioId)!;
      setSelectedScenarioId(target.id);
      setSelectedNode(target.nodes[0]);
      setActiveFault("nominal");
      setSelectedAnswer(null);
      setShowExplanation(false);
      setCritique(null);
    }
  }, [initialScenarioId]);

  // Hydrate Architecture Progress from Firestore when authenticated
  useEffect(() => {
    if (!user?.uid) return;
    let cancelled = false;
    getArchitectureProgressFromFirestore(user.uid)
      .then((cloudMap) => {
        if (cancelled || !cloudMap || Object.keys(cloudMap).length === 0) return;
        setProgressByScenario((prev) => {
          const merged = { ...prev, ...cloudMap };
          try {
            localStorage.setItem(ARCH_STORAGE_KEY, JSON.stringify(merged));
          } catch {}
          return merged;
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user?.uid]);

  const currentProgress: ArchitectureProgressRecord = useMemo(() => {
    const existing = progressByScenario[currentScenario.id];
    if (existing) return existing;
    return {
      scenarioId: currentScenario.id,
      exploredNodeIds: [currentScenario.nodes[0].id],
      simulatedFaultsTested: ["nominal"],
      enabledGuardrails: currentScenario.defaultGuardrails,
      challengePassed: false,
      updatedAt: new Date().toISOString(),
    };
  }, [progressByScenario, currentScenario]);

  const persistScenarioProgress = useCallback(
    (scenarioId: string, updater: (prev: ArchitectureProgressRecord) => ArchitectureProgressRecord) => {
      const scen = ARCHITECTURE_SCENARIOS.find((s) => s.id === scenarioId) || ARCHITECTURE_SCENARIOS[0];
      setProgressByScenario((prev) => {
        const base: ArchitectureProgressRecord = prev[scenarioId] || {
          scenarioId,
          exploredNodeIds: [scen.nodes[0].id],
          simulatedFaultsTested: ["nominal"],
          enabledGuardrails: scen.defaultGuardrails,
          challengePassed: false,
          updatedAt: new Date().toISOString(),
        };
        const updated: ArchitectureProgressRecord = {
          ...updater(base),
          scenarioId,
          updatedAt: new Date().toISOString(),
        };
        const nextMap = { ...prev, [scenarioId]: updated };
        try {
          localStorage.setItem(ARCH_STORAGE_KEY, JSON.stringify(nextMap));
        } catch {}
        if (user?.uid) {
          syncArchitectureProgressToFirestore(user.uid, updated).catch(() => {});
        }
        return nextMap;
      });
    },
    [user?.uid]
  );

  const enabledGuardrails = currentProgress.enabledGuardrails || currentScenario.defaultGuardrails;

  const getNodeHealth = useCallback(
    (node: ArchitectureNode): { state: "nominal" | "mitigated" | "degraded"; label: string } => {
      if (activeFault === "nominal") {
        return { state: "nominal", label: "Nominal" };
      }
      const impacted = node.vulnerableTo?.includes(activeFault);
      if (!impacted) {
        return { state: "nominal", label: "Nominal" };
      }
      const isMitigated = Boolean(
        (node.mitigatedBy && enabledGuardrails.includes(node.mitigatedBy)) ||
          currentScenario.guardrails.some(
            (g) => enabledGuardrails.includes(g.id) && g.mitigates.includes(activeFault)
          )
      );
      if (isMitigated) {
        return { state: "mitigated", label: "Mitigated" };
      }
      return { state: "degraded", label: "Fault Exposed" };
    },
    [activeFault, enabledGuardrails, currentScenario.guardrails]
  );

  const sandboxComplianceScore = useMemo(() => {
    const guardrailRatio = enabledGuardrails.length / Math.max(1, currentScenario.guardrails.length);
    const degradedCount = currentScenario.nodes.filter((n) => getNodeHealth(n).state === "degraded").length;
    return Math.max(25, Math.min(100, Math.round(55 + guardrailRatio * 45 - degradedCount * 18)));
  }, [enabledGuardrails.length, currentScenario, getNodeHealth]);

  const totalSandboxXP = useMemo(() => {
    return Object.values(progressByScenario).reduce((sum, rec) => {
      let pts = (rec.exploredNodeIds?.length || 0) * 15 + (rec.simulatedFaultsTested?.length || 0) * 20;
      if (rec.challengePassed) pts += 100;
      if (typeof rec.aiCritiqueScore === "number") pts += 40;
      return sum + pts;
    }, 0);
  }, [progressByScenario]);

  const handleSelectScenario = (id: string) => {
    triggerHaptic("light");
    const scen = ARCHITECTURE_SCENARIOS.find((s) => s.id === id);
    if (!scen) return;
    setSelectedScenarioId(id);
    setSelectedNode(scen.nodes[0]);
    setActiveFault("nominal");
    setSelectedAnswer(null);
    setShowExplanation(false);
    setCritique(null);
    setCritiqueError(null);
    dispatchStudyEvent({
      sourceTab: "architecture",
      domainId: scen.nodes[0].category,
      topic: scen.title,
      outcome: "explored",
    });
  };

  const handleSelectNode = (node: ArchitectureNode) => {
    triggerHaptic("light");
    setSelectedNode(node);
    persistScenarioProgress(currentScenario.id, (prev) => ({
      ...prev,
      exploredNodeIds: prev.exploredNodeIds.includes(node.id)
        ? prev.exploredNodeIds
        : [...prev.exploredNodeIds, node.id],
    }));
  };

  const handleSelectFault = (fault: FaultType) => {
    triggerHaptic("light");
    setActiveFault(fault);
    setCritique(null);
    persistScenarioProgress(currentScenario.id, (prev) => ({
      ...prev,
      simulatedFaultsTested: prev.simulatedFaultsTested.includes(fault)
        ? prev.simulatedFaultsTested
        : [...prev.simulatedFaultsTested, fault],
    }));
  };

  const handleToggleGuardrail = (guardrailId: string) => {
    triggerHaptic("light");
    setCritique(null);
    persistScenarioProgress(currentScenario.id, (prev) => {
      const current = prev.enabledGuardrails || currentScenario.defaultGuardrails;
      const next = current.includes(guardrailId)
        ? current.filter((g) => g !== guardrailId)
        : [...current, guardrailId];
      return { ...prev, enabledGuardrails: next };
    });
  };

  const handleRunAICritique = async () => {
    if (critiqueLoading) return;
    triggerHaptic("light");
    setCritiqueLoading(true);
    setCritiqueError(null);
    try {
      const res = await fetch("/api/gemini/architecture-critique", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scenarioId: currentScenario.id,
          scenarioTitle: currentScenario.title,
          activeFault,
          certTrack,
          enabledGuardrails,
          nodes: currentScenario.nodes.map((n) => n.name),
        }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || "Architecture Critique unavailable.");
      }
      const result: ArchitectureCritiqueResult = data;
      setCritique(result);
      persistScenarioProgress(currentScenario.id, (prev) => ({
        ...prev,
        aiCritiqueScore: result.overallScore,
        lastCritiqueSummary: result.summary,
      }));
      addXP(25, "AI Architecture Critique");
      dispatchStudyEvent({
        sourceTab: "architecture",
        pillar: "reliability",
        topic: `${currentScenario.title} Critique (${activeFault})`,
        outcome: result.overallScore >= 75 ? "correct" : "review",
      });
    } catch (err: any) {
      setCritiqueError(err?.message || "Failed to generate architecture critique.");
    } finally {
      setCritiqueLoading(false);
    }
  };

  const handleAnswerSubmit = (optionId: string) => {
    triggerHaptic("light");
    setSelectedAnswer(optionId);
    setShowExplanation(true);
    const opt = currentScenario.challenge.options.find((o) => o.id === optionId);
    if (opt?.correct) {
      addXP(60, `Architecture Mastery · ${currentScenario.id}`);
      persistScenarioProgress(currentScenario.id, (prev) => ({
        ...prev,
        challengePassed: true,
      }));
    }
    dispatchStudyEvent({
      sourceTab: "architecture",
      domainId: selectedNode?.category || "reliability",
      topic: `${currentScenario.title}${selectedNode ? ` (${selectedNode.name})` : ""}`,
      outcome: opt?.correct ? "correct" : "incorrect",
    });
  };

  const isTourPlaying = isGlobalPlaying && currentLesson?.id === `arch-blueprint-${currentScenario.id}`;
  const isNodeAudioPlaying = isGlobalPlaying && currentLesson?.id === `arch-node-${currentScenario.id}-${selectedNode.id}`;

  return (
    <div className="space-y-6 animate-fade-in pb-10" id="visual-architecture-studio">
      {/* Studio Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-[#FF9900]">Visual Topology Sandbox</span>
              <span aria-hidden="true">·</span>
              <span>Fault Simulator & Well-Architected Critique</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{certTrack}</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight text-balance flex items-center gap-2.5">
              <Compass className="w-6 h-6 text-[#FF9900] shrink-0" />
              <span>Visual Architecture & Blueprint Studio</span>
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
              Inject real-world cloud failures, toggle AWS guardrails, audit topologies with Gemini AI, and jump straight between live diagrams and Blueprint chapters.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0 flex-wrap">
            <div className="px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center gap-2.5">
              <Award className="w-5 h-5 text-[#FF9900]" />
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Sandbox XP</div>
                <div className="text-sm font-bold text-slate-900 dark:text-white font-mono tabular-nums">
                  +{totalSandboxXP} XP
                </div>
              </div>
            </div>
            {onOpenBlueprintChapter && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("light");
                  onOpenBlueprintChapter(currentScenario.blueprintChapterId);
                }}
                className="min-h-[44px] px-4 rounded-xl bg-slate-900 dark:bg-[#FF9900] text-white dark:text-slate-950 text-xs font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <BookOpen className="w-4 h-4" />
                <span>Open Blueprint Chapter</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Scenario Selector Tabs */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {ARCHITECTURE_SCENARIOS.map((scen) => {
          const rec = progressByScenario[scen.id];
          const isSelected = selectedScenarioId === scen.id;
          return (
            <button
              key={scen.id}
              type="button"
              onClick={() => handleSelectScenario(scen.id)}
              className={`min-h-[88px] p-4 rounded-2xl border text-left transition-colors cursor-pointer flex flex-col justify-between gap-2 ${
                isSelected
                  ? "bg-slate-900 dark:bg-slate-800 text-white border-[#FF9900]"
                  : "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className={`font-semibold ${isSelected ? "text-[#FF9900]" : "text-slate-500 dark:text-slate-400"}`}>
                  {scen.trackLabel}
                </span>
                <span className="font-mono tabular-nums flex items-center gap-1">
                  {rec?.challengePassed && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />}
                  <span className={isSelected ? "text-slate-300" : "text-slate-400"}>
                    {rec?.exploredNodeIds?.length || 0}/{scen.nodes.length} nodes
                  </span>
                </span>
              </div>
              <div>
                <h3 className="font-bold text-sm tracking-tight">{scen.title}</h3>
                <p className={`text-xs mt-1 line-clamp-1 ${isSelected ? "text-slate-300" : "text-slate-500 dark:text-slate-400"}`}>
                  {scen.subtitle}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Two-Zone Sandbox Layout (65% Stage / 35% Inspector & Control Deck) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT STAGE: Interactive Topology Sandbox & Fault Simulator (7 cols) */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-5 shadow-xs">
          {/* Stage Top Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <Globe className="w-4 h-4 text-[#FF9900]" />
                <span className="font-bold text-slate-900 dark:text-white">{currentScenario.title}</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {currentScenario.description}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                const nodeSummary = currentScenario.nodes
                  .map((n, i) => `Component ${i + 1}: ${n.name}. ${n.description} Exam tip: ${n.examTip}`)
                  .join(" ");
                playLesson(
                  {
                    id: `arch-blueprint-${currentScenario.id}`,
                    title: currentScenario.title,
                    module: "Architecture Sandbox",
                    text: `${currentScenario.title}. Fault mode: ${activeFault}. Guardrails enabled: ${enabledGuardrails.join(", ") || "none"}. ${nodeSummary}`,
                  },
                  { toggleIfSame: true }
                );
              }}
              className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors shrink-0 whitespace-nowrap ${
                isTourPlaying
                  ? "bg-[#FF9900] text-slate-950 border-amber-500"
                  : "bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#FF9900]"
              }`}
            >
              <Headphones className="w-4 h-4 text-[#FF9900]" />
              <span>{isTourPlaying ? "Pause Tour" : "Audio Walkthrough"}</span>
            </button>
          </div>

          {/* Fault Injection Simulator Bar */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Activity className="w-4 h-4 text-[#FF9900]" />
                <span>Fault Injection Simulator</span>
              </span>
              <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                Resilience Score: <strong className={sandboxComplianceScore >= 75 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}>{sandboxComplianceScore}%</strong>
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {FAULT_MODES.map((fm) => {
                const active = activeFault === fm.id;
                return (
                  <button
                    key={fm.id}
                    type="button"
                    onClick={() => handleSelectFault(fm.id)}
                    className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-semibold text-left transition-colors cursor-pointer ${
                      active
                        ? fm.id === "nominal"
                          ? "bg-emerald-600 text-white border-emerald-600"
                          : "bg-rose-600 text-white border-rose-600"
                        : "bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700"
                    }`}
                  >
                    <div className="truncate">{fm.label}</div>
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {FAULT_MODES.find((f) => f.id === activeFault)?.summary}
            </p>
          </div>

          {/* Interactive Topology Canvas */}
          <div className="relative rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 sm:p-5 space-y-4 overflow-hidden">
            {/* Subtle Blueprint Gridlines */}
            <div
              className="absolute inset-0 pointer-events-none opacity-[0.06] dark:opacity-[0.08]"
              style={{
                backgroundImage:
                  "linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)",
                backgroundSize: "24px 24px",
              }}
            />

            {/* Animated Request Flow Indicator */}
            <div className="relative z-10 flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 border-b border-slate-200/70 dark:border-slate-800 pb-2.5">
              <span>Live Request Path · Tier 1 → Tier {currentScenario.nodes.length}</span>
              <span className="flex items-center gap-1.5 font-semibold">
                {currentScenario.nodes.some((n) => getNodeHealth(n).state === "degraded") ? (
                  <span className="text-rose-600 dark:text-rose-400 flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Fault Detected — Enable Guardrail
                  </span>
                ) : (
                  <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Healthy Failover Path
                  </span>
                )}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 relative z-10">
              {currentScenario.nodes.map((node, index) => {
                const isSelected = selectedNode.id === node.id;
                const health = getNodeHealth(node);
                return (
                  <motion.button
                    key={node.id}
                    type="button"
                    whileTap={{ scale: 0.985 }}
                    onClick={() => handleSelectNode(node)}
                    className={`p-4 rounded-xl border text-left transition-colors cursor-pointer flex flex-col justify-between gap-2.5 ${
                      health.state === "degraded"
                        ? "bg-rose-50 dark:bg-rose-950/30 border-rose-400 dark:border-rose-700"
                        : isSelected
                        ? "bg-white dark:bg-slate-900 border-[#FF9900] ring-2 ring-[#FF9900]/20"
                        : "bg-white dark:bg-slate-900/90 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          Node 0{index + 1} · {node.shortRole}
                        </div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                          {node.name}
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-semibold flex items-center gap-1 shrink-0 ${
                          health.state === "degraded"
                            ? "text-rose-600 dark:text-rose-400"
                            : health.state === "mitigated"
                            ? "text-sky-600 dark:text-sky-400"
                            : "text-emerald-600 dark:text-emerald-400"
                        }`}
                      >
                        {health.state === "degraded" ? (
                          <AlertTriangle className="w-3.5 h-3.5" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        <span>{health.label}</span>
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                      {node.description}
                    </p>
                  </motion.button>
                );
              })}
            </div>
          </div>

          {/* Toggleable AWS Architecture Guardrails */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Sliders className="w-4 h-4 text-[#FF9900]" />
                <span>Interactive Guardrail Controls</span>
              </span>
              <span className="text-slate-500 dark:text-slate-400">
                Toggle defenses to absorb injected faults
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {currentScenario.guardrails.map((g) => {
                const enabled = enabledGuardrails.includes(g.id);
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => handleToggleGuardrail(g.id)}
                    className={`min-h-[44px] px-3.5 py-2.5 rounded-xl border text-left transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                      enabled
                        ? "bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-500/50 text-slate-900 dark:text-white"
                        : "bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{g.label}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {g.pillarHint}
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-mono font-bold shrink-0 ${
                        enabled ? "text-emerald-600 dark:text-emerald-400" : "text-slate-400"
                      }`}
                    >
                      {enabled ? "ON" : "OFF"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* AI Architecture Critique Action Bar */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Audit your live guardrail configuration against Well-Architected exam rules.
            </div>
            <button
              type="button"
              onClick={handleRunAICritique}
              disabled={critiqueLoading}
              className="min-h-[44px] px-4 rounded-xl bg-slate-900 dark:bg-[#FF9900] text-white dark:text-slate-950 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {critiqueLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>{critiqueLoading ? "Critiquing Topology..." : "Run AI Architecture Critique"}</span>
            </button>
          </div>

          {critiqueError && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
              {critiqueError}
            </div>
          )}

          {critique && (
            <div className="p-4 sm:p-5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <span className="font-semibold text-[#FF9900]">Archie Architecture Critique</span>
                    <span aria-hidden="true">·</span>
                    <span>{critique.resilienceRating}</span>
                    {critique.cached && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Cached</span>
                      </>
                    )}
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                    {critique.summary}
                  </p>
                </div>
                <div className="font-mono tabular-nums text-right shrink-0">
                  <span className="text-2xl font-bold text-slate-900 dark:text-white">{critique.overallScore}</span>
                  <span className="text-xs text-slate-400"> / 100</span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <div className="font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>Single Points of Failure</span>
                  </div>
                  <ul className="space-y-1 text-slate-600 dark:text-slate-300 list-disc pl-4">
                    {critique.singlePointsOfFailure.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
                <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <div className="font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Prioritized Fixes</span>
                  </div>
                  <ul className="space-y-1 text-slate-600 dark:text-slate-300 list-disc pl-4">
                    {critique.prioritizedFixes.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {critique.wellArchitectedDelta}
                </span>
                <div className="flex items-center gap-2 flex-wrap">
                  {onOpenBlueprintChapter && (
                    <button
                      type="button"
                      onClick={() => onOpenBlueprintChapter(critique.recommendedBlueprintChapterId)}
                      className="min-h-[38px] px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-[#FF9900] text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5 text-[#FF9900]" />
                      <span>Read Blueprint Chapter</span>
                    </button>
                  )}
                  {onLaunchProfessorDrill && (
                    <button
                      type="button"
                      onClick={() =>
                        onLaunchProfessorDrill({
                          sourceTab: "visual-architecture",
                          topic: critique.recommendedProfessorTopic,
                          pillar: "reliability",
                          preferredMode: "whiteboard",
                          summonAgent: "archie",
                          prompt: `Architecture Critique Follow-Up for "${currentScenario.title}" (Fault: ${activeFault}, Score: ${critique.overallScore}/100). Walk me through how to eliminate: ${critique.singlePointsOfFailure.join("; ")} and test me with a Socratic checkpoint.`,
                        })
                      }
                      className="min-h-[38px] px-3 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 text-xs font-semibold text-cyan-700 dark:text-cyan-300 flex items-center gap-1.5 cursor-pointer"
                    >
                      <Bot className="w-3.5 h-3.5" />
                      <span>Drill with Professor</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT DECK: Selected Service Inspector & Blueprint Check (5 cols) */}
        <div className="lg:col-span-5 space-y-5">
          {/* Selected Node Inspector */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3.5">
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {selectedNode.category} · {selectedNode.shortRole}
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                  {selectedNode.name}
                </h3>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("light");
                    playLesson(
                      {
                        id: `arch-node-${currentScenario.id}-${selectedNode.id}`,
                        title: selectedNode.name,
                        module: "Architecture Node",
                        text: `${selectedNode.name}. ${selectedNode.description} Exam tip: ${selectedNode.examTip}. Security pillar: ${selectedNode.securityPillar}. Cost pillar: ${selectedNode.costPillar}.`,
                      },
                      { toggleIfSame: true }
                    );
                  }}
                  className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    isNodeAudioPlaying
                      ? "bg-[#FF9900] text-slate-950 border-amber-500"
                      : "bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-[#FF9900]"
                  }`}
                >
                  {isNodeAudioPlaying ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  <span>{isNodeAudioPlaying ? "Stop" : "Listen"}</span>
                </button>
              </div>
            </div>

            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              {selectedNode.description}
            </p>

            <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-800/50 space-y-1">
              <div className="text-[11px] font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5" />
                <span>Exam Decision Cue</span>
              </div>
              <p className="text-xs text-amber-950 dark:text-amber-100 leading-relaxed">
                {selectedNode.examTip}
              </p>
            </div>

            <div className="space-y-2 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">Security Pillar</div>
                <p className="text-slate-600 dark:text-slate-300 mt-0.5">{selectedNode.securityPillar}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] font-bold text-amber-600 dark:text-amber-400">Cost Optimization</div>
                <p className="text-slate-600 dark:text-slate-300 mt-0.5">{selectedNode.costPillar}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] font-bold text-sky-600 dark:text-sky-400">Performance Efficiency</div>
                <p className="text-slate-600 dark:text-slate-300 mt-0.5">{selectedNode.performancePillar}</p>
              </div>
            </div>

            {onLaunchProfessorDrill && (
              <button
                type="button"
                onClick={() =>
                  onLaunchProfessorDrill({
                    sourceTab: "visual-architecture",
                    topic: selectedNode.name,
                    pillar: "security",
                    preferredMode: "whiteboard",
                    summonAgent: "archie",
                    prompt: `Whiteboard & Socratic Drill on ${selectedNode.name} inside "${currentScenario.title}". Exam cue: "${selectedNode.examTip}". Walk me through how this service interacts with neighboring tiers and quiz me.`,
                  })
                }
                className="w-full min-h-[42px] px-4 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 text-xs font-semibold text-cyan-700 dark:text-cyan-300 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Bot className="w-4 h-4" />
                <span>Drill {selectedNode.name} with Professor Cloud</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Blueprint Scenario Check */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#FF9900]" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Blueprint Scenario Check</h3>
              </div>
              {currentProgress.challengePassed && (
                <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Passed
                </span>
              )}
            </div>

            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 leading-relaxed">
              {currentScenario.challenge.question}
            </p>

            <div className="space-y-2">
              {currentScenario.challenge.options.map((option) => {
                const isSelected = selectedAnswer === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => handleAnswerSubmit(option.id)}
                    disabled={showExplanation}
                    className={`w-full min-h-[44px] p-3 rounded-xl border text-left text-xs transition-colors flex items-start gap-2.5 cursor-pointer ${
                      showExplanation
                        ? option.correct
                          ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-500 text-emerald-900 dark:text-emerald-200"
                          : isSelected
                          ? "bg-rose-50 dark:bg-rose-950/30 border-rose-500 text-rose-900 dark:text-rose-200"
                          : "bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-400 opacity-65"
                        : "bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-[#FF9900]"
                    }`}
                  >
                    <span className="font-mono font-bold shrink-0 text-[#FF9900]">
                      {option.id.toUpperCase()}.
                    </span>
                    <span className="flex-1 leading-relaxed">{option.text}</span>
                  </button>
                );
              })}
            </div>

            {showExplanation && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <div
                  className={`p-3 rounded-xl text-xs border ${
                    currentScenario.challenge.options.find((o) => o.id === selectedAnswer)?.correct
                      ? "bg-emerald-50 dark:bg-emerald-950/25 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200"
                      : "bg-rose-50 dark:bg-rose-950/25 border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200"
                  }`}
                >
                  <div className="font-bold mb-1">
                    {currentScenario.challenge.options.find((o) => o.id === selectedAnswer)?.correct
                      ? "Correct Architectural Decision"
                      : "Distractor Triggered"}
                  </div>
                  <p className="leading-relaxed">
                    {currentScenario.challenge.options.find((o) => o.id === selectedAnswer)?.explanation}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedAnswer(null);
                    setShowExplanation(false);
                  }}
                  className="w-full min-h-[40px] bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-semibold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Reset Scenario Check</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
