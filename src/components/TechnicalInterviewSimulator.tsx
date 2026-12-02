import React, { useState, useEffect, useRef } from "react";
import { motion } from "motion/react";
import { User } from "firebase/auth";
import {
  Briefcase,
  Video,
  Clock,
  Map,
  UserCheck,
  Award,
  Sparkles,
  ArrowRight,
  Check,
  RefreshCw,
  AlertCircle,
  Mic,
  Square,
  Play,
  Pause,
  Save,
  Loader2,
  HelpCircle,
  Volume2,
  Bot,
  PlusCircle,
  Compass,
  MessageSquare,
} from "lucide-react";
import {
  auth,
  saveInterviewSessionToCloud,
  saveActiveInterviewSessionState,
  getMostRecentActiveInterviewSession,
  markInterviewSessionCompleted,
  ActiveInterviewSessionDoc,
} from "../lib/firebase";
import { getRoadmapFromCloud, saveRoadmapToCloud } from "../lib/db-client";
import { useAgentWorkforce } from "../contexts/AgentWorkforceContext";
import { useAudioLesson } from "../contexts/AudioLessonContext";
import { Flashcard, TrickQuestion } from "../types";
import { HoneFollowUpTurn, ProfessorDrillIntent } from "../types/studyLoop";
import { mintCustomFlashcardRecord } from "../services/fsrsService";
import { addXP } from "../services/gamificationService";
import { triggerHaptic } from "../utils/haptics";
import { HonePathwayView } from "./HonePathwayView";

interface Interviewer {
  id: string;
  name: string;
  role: string;
  avatarBg: string;
  emoji: string;
  tone: string;
  focusArea: string;
}

interface InterviewScenario {
  id: string;
  title: string;
  domain: string;
  domainId: string;
  difficulty: "Beginner" | "Intermediate" | "Advanced";
  question: string;
  requiredKeywords: string[];
  helperTips: string[];
  optimalResponseStructure: string;
}

interface ScorecardResult {
  matchPercent: number;
  grade: "Exemplary" | "Proficient" | "Developing" | "Needs Review";
  foundKeywords: string[];
  missingKeywords: string[];
  interviewerFeedback: string;
  rubricScores: {
    accuracy: number;
    communication: number;
    bestPractices: number;
    businessValue: number;
  };
}

const INTERVIEWERS: Interviewer[] = [
  {
    id: "int-1",
    name: "Sarah Jenkins",
    role: "Lead Cloud Solutions Architect",
    avatarBg: "bg-gradient-to-tr from-sky-600 to-indigo-500",
    emoji: "👩‍💻",
    tone: "Professional, analytical, focuses on AWS Well-Architected Framework compliance.",
    focusArea: "High Availability & Multi-Region Resiliency",
  },
  {
    id: "int-2",
    name: "Raj Patel",
    role: "Director of DevSecOps & Security",
    avatarBg: "bg-gradient-to-tr from-emerald-600 to-teal-500",
    emoji: "👨‍💻",
    tone: "Meticulous, safety-first, values Least Privilege, network segregation, and KMS keys.",
    focusArea: "Cloud Security, IAM & Identity Management",
  },
  {
    id: "int-3",
    name: "Marcus Sterling",
    role: "VP of Cloud Economics & FinOps",
    avatarBg: "bg-gradient-to-tr from-amber-500 to-orange-500",
    emoji: "👨‍💼",
    tone: "Business-savvy, metrics-driven, hates idle capacity, loves Spot Instances and Savings Plans.",
    focusArea: "Cloud Cost Optimization & AWS Billing",
  },
];

const SCENARIOS: InterviewScenario[] = [
  {
    id: "sc-1",
    title: "The Sluggish E-Commerce Database",
    domain: "Technology & Services",
    domainId: "cloud-technology",
    difficulty: "Intermediate",
    question:
      "Our flagship retail application runs on virtual machines, and during seasonal shopping events, our relational database bottlenecks, causing page load failures. What AWS database architectures and best practices should we implement to resolve scaling bottlenecks and guarantee high availability?",
    requiredKeywords: ["Aurora", "Multi-AZ", "Read Replicas", "ElastiCache", "Auto Scaling"],
    helperTips: [
      "Mention Amazon Aurora for modern cloud-native relational databases with self-healing features.",
      "Advocate for Multi-AZ deployments to ensure high availability and automatic failover.",
      "Recommend Read Replicas to offload traffic from the primary read-write database node.",
      "Incorporate Amazon ElastiCache (Redis/Memcached) for lightning-fast memory caching of repetitive queries.",
    ],
    optimalResponseStructure:
      "Start by analyzing the database bottleneck. Introduce Amazon Aurora as the serverless or provisioned relational engine. Detail how Multi-AZ guarantees instant failover. Explain how spinning up Read Replicas segregates heavy reporting/read operations. Conclude with adding a caching layer like ElastiCache to offload the database entirely.",
  },
  {
    id: "sc-2",
    title: "Addressing the Over-Privileged VM",
    domain: "Security & Compliance",
    domainId: "security-compliance",
    difficulty: "Beginner",
    question:
      "A developer is asking for full AdministratorAccess credentials to be hardcoded inside an application configuration file on an EC2 instance. They claim this is required so the application can fetch files from Amazon S3 and publish messages to Amazon SQS. How would you secure this scenario following AWS core security guidelines?",
    requiredKeywords: ["IAM Role", "Least Privilege", "IAM Policy", "Access Keys", "Temporary Credentials"],
    helperTips: [
      "Explicitly reject hardcoding long-term Access Keys or using full Admin rights.",
      "Use IAM Roles attached directly to the EC2 instance (instance profiles).",
      "Explain the Principle of Least Privilege: granting only s3:GetObject and sqs:SendMessage permissions.",
      "Point out that IAM Roles supply secure temporary credentials automatically rotated by AWS.",
    ],
    optimalResponseStructure:
      "Decline hardcoding credentials immediately. Introduce the concept of IAM Roles for EC2 instances. Formulate a custom IAM policy with minimal actions (e.g. S3 read, SQS write). Emphasize that IAM Roles automatically generate temporary, self-rotating credentials, eliminating hardcoded secret exposures.",
  },
  {
    id: "sc-3",
    title: "High-Priority Disaster Recovery Policy",
    domain: "Cloud Concepts & Tech",
    domainId: "cloud-concepts",
    difficulty: "Advanced",
    question:
      "A financial service client requires a bulletproof multi-region Disaster Recovery plan. They specified a Recovery Point Objective (RPO) of under 10 minutes and a Recovery Time Objective (RTO) of under 15 minutes. Which architectural options and AWS replication technologies support these strict SLAs?",
    requiredKeywords: ["Warm Standby", "Pilot Light", "Multi-Region", "Route 53 Failover", "Global Database"],
    helperTips: [
      "Compare DR methods: Backup & Restore vs. Pilot Light vs. Warm Standby vs. Multi-Site Active-Active.",
      "Select Warm Standby or Multi-Region Active-Active for extremely aggressive RTOs under 15 minutes.",
      "Incorporate Route 53 DNS Failover (with health checks) to route external users to the backup region automatically.",
      "Propose Amazon Aurora Global Database for sub-second database replication across geographical zones.",
    ],
    optimalResponseStructure:
      "Acknowledge the strict 10-minute RPO / 15-minute RTO. Recommend a Warm Standby or Active-Active Multi-Region strategy. Deploy Route 53 Routing Policies (Failover or Latency-based) for instant traffic routing. Set up Aurora Global Database for real-time replica streams across regions. Explain the cost vs. recovery speed tradeoffs.",
  },
  {
    id: "sc-4",
    title: "Aggressive Development Budget Overruns",
    domain: "Billing & Cost Management",
    domainId: "billing-pricing",
    difficulty: "Intermediate",
    question:
      "The engineering team has spun up hundreds of sandbox environments for testing, causing the monthly AWS bill to spike dramatically. Developers frequently leave instances running over weekends. What structural billing features, pricing models, and automation can we deploy to optimize costs?",
    requiredKeywords: ["Cost Explorer", "AWS Budgets", "Savings Plans", "Spot Instances", "Instance Scheduler"],
    helperTips: [
      "Use AWS Cost Explorer to analyze and visualize where expenditures are occurring.",
      "Configure AWS Budgets with proactive email/SMS alarms based on actual and forecasted spending.",
      "Use AWS Instance Scheduler to automatically stop EC2 test systems outside business hours.",
      "Utilize Spot Instances for temporary non-critical dev containers to save up to 90% compared to On-Demand.",
    ],
    optimalResponseStructure:
      "Deploy AWS Cost Explorer for deep analytics of the sudden spikes. Implement AWS Budgets with active threshold notifications. Configure AWS Instance Scheduler to shut down dev virtual machines on weekends and evenings. Transition non-production test containers to Spot Instances and lock in predictable continuous workloads with AWS Savings Plans.",
  },
  {
    id: "sc-5",
    title: "Defending Against DDoS & Bot Scrapers",
    domain: "Security & Compliance",
    domainId: "security-compliance",
    difficulty: "Intermediate",
    question:
      "A global application is suffering from recurring Distributed Denial of Service (DDoS) attempts at the network layer and high-volume scraper bots stealing proprietary API data. What multi-tier AWS edge-security architecture would you propose to shield the application?",
    requiredKeywords: ["WAF", "Shield Advanced", "CloudFront", "Security Groups", "Route 53"],
    helperTips: [
      "Place Amazon CloudFront at the front line as a globally distributed Content Delivery Network (CDN).",
      "Deploy AWS Shield Advanced for massive Layer 3/4 protection and specialized 24/7 DDoS response.",
      "Attach AWS WAF (Web Application Firewall) to CloudFront to inspect Layer 7 HTTP rules and block bot traffic.",
      "Configure VPC Security Groups to reject all traffic except requests sourced directly from CloudFront IP blocks.",
    ],
    optimalResponseStructure:
      "Design defense-in-depth starting from the edge. Set up Amazon Route 53 and Amazon CloudFront to absorb network-level spikes globally. Subscribe to AWS Shield Advanced for proactive protection and DRT expert engagement. Implement AWS WAF rulesets targeting SQL Injection and crawler scripts. Limit backend Security Groups to trust only CloudFront proxies.",
  },
  {
    id: "sc-6",
    title: "The Scalable Serverless Microservice API",
    domain: "Technology & Services",
    domainId: "cloud-technology",
    difficulty: "Beginner",
    question:
      "Our development team is launching a new public API that needs to scale instantly from zero to thousands of requests with minimal operations overhead. They also need a fully managed NoSQL database. What serverless AWS architecture would you design?",
    requiredKeywords: ["Lambda", "API Gateway", "DynamoDB", "S3", "CloudWatch"],
    helperTips: [
      "Utilize Amazon API Gateway to receive HTTPS endpoints and throttle traffic.",
      "Execute application logic inside AWS Lambda functions for zero-admin serverless compute.",
      "Save transactional data inside Amazon DynamoDB for seamless high-throughput NoSQL storage.",
      "Store static front-end assets inside Amazon S3 and monitor performance with Amazon CloudWatch.",
    ],
    optimalResponseStructure:
      "Propose placing Amazon API Gateway at the public boundary. Integrate API Gateway directly with AWS Lambda functions to handle backend microservice routing. Write persistent transactional state to Amazon DynamoDB, a fully managed NoSQL catalog. Configure Amazon CloudWatch for unified logging and set up S3 static website hosting for front-end presentation.",
  },
  {
    id: "sc-7",
    title: "The Shared Responsibility Boundary",
    domain: "Cloud Concepts & Tech",
    domainId: "cloud-concepts",
    difficulty: "Beginner",
    question:
      "A customer wants to deploy a proprietary medical records application onto AWS EC2 instances, and is confused about who handles what. Specifically, who is responsible for patching the guest operating system, securing physical data centers, and encrypting customer data?",
    requiredKeywords: ["Shared Responsibility", "AWS Artifact", "Guest OS", "Infrastructure", "Encryption"],
    helperTips: [
      "Reference the AWS Shared Responsibility Model to split duties cleanly.",
      "State that AWS is responsible for security 'OF' the cloud (hardware, physical data centers, hypervisor).",
      "State that the customer is responsible for security 'IN' the cloud (patching the Guest OS, firewalls, and data encryption).",
      "Mention AWS Artifact to download compliance and security audit reports.",
    ],
    optimalResponseStructure:
      "Reference the AWS Shared Responsibility Model explicitly. Clarify that AWS secures 'OF' the cloud—shielding hardware, hypervisors, global infrastructure, and physical vaults. Explain that the client owns security 'IN' the cloud—meaning they must patch the Guest OS, manage application firewalls, set up KMS Encryption, and govern IAM permissions. Point them to AWS Artifact for compliance validation reports.",
  },
  {
    id: "sc-8",
    title: "The Secure Multi-Tier VPC Layout",
    domain: "Security & Compliance",
    domainId: "security-compliance",
    difficulty: "Advanced",
    question:
      "We are building an enterprise billing application that must run behind virtual machines. The app server must access the internet for updates, but the database must never be exposed directly to the outside world. How do you design a secure multi-tier virtual network to satisfy these rules?",
    requiredKeywords: ["VPC", "Private Subnet", "NAT Gateway", "Internet Gateway", "Network ACL"],
    helperTips: [
      "Design an isolated Amazon Virtual Private Cloud (VPC) spanning multiple Availability Zones.",
      "Deploy public subnets for the load balancers and NAT Gateways.",
      "Deploy private subnets for the application servers and database engines.",
      "Configure an Internet Gateway for public ingress, a NAT Gateway to allow private subnet internet egress, and Network ACLs as subnet boundaries.",
    ],
    optimalResponseStructure:
      "Begin by provisioning an Amazon VPC (Virtual Private Cloud). Segment the VPC into Public Subnets (facing the Internet Gateway) and Private Subnets. Place the public-facing Load Balancer in the public subnet, and the app VMs and database in isolated private subnets. Route private subnet internet outbound traffic through a secure NAT Gateway. Enforce subnet boundaries utilizing stateless Network ACLs and stateful Security Groups.",
  },
];

const VOCAB_DEFINITIONS: Record<string, string> = {
  Aurora: "Amazon Aurora: High-performance, fully managed relational database engine compatible with MySQL and PostgreSQL with 6-way storage replication.",
  "Multi-AZ": "Multi-AZ Deployment: Synchronous standby replicas in a separate Availability Zone enabling automatic failover and high availability.",
  "Read Replicas": "Read Replicas: Asynchronous secondary database instances used to offload heavy read queries from the primary database node.",
  ElastiCache: "Amazon ElastiCache: Fully managed in-memory caching service (Redis / Memcached) delivering sub-millisecond query performance.",
  "Auto Scaling": "AWS Auto Scaling: Automatically adjusts compute capacity up or down based on live demand to balance cost and availability.",
  "IAM Role": "IAM Role: Temporary identity with attached permission policies assumed by AWS services (e.g., EC2) without hardcoded static keys.",
  "Least Privilege": "Principle of Least Privilege: Granting users or services strictly the minimum permissions required to perform their task.",
  "IAM Policy": "IAM Policy: JSON document defining explicit Allow/Deny permissions attached to IAM Users, Groups, or Roles.",
  "Access Keys": "Access Keys: Long-term credentials (Access Key ID + Secret Access Key) that must never be hardcoded in application code.",
  "Temporary Credentials": "Temporary Credentials: Short-lived credentials issued by AWS STS or IAM Roles that automatically rotate.",
  "Warm Standby": "Warm Standby: DR strategy maintaining a scaled-down, live production copy in a backup Region for rapid scale-up failover.",
  "Pilot Light": "Pilot Light: DR strategy running only core data replication live while compute stays off until disaster recovery activation.",
  "Multi-Region": "Multi-Region Architecture: Replicating workloads across distinct geographic AWS Regions to survive regional disasters.",
  "Route 53 Failover": "Route 53 Failover Routing: Automated DNS health-check routing that shifts traffic to a healthy secondary Region.",
  "Global Database": "Amazon Aurora Global Database: Multi-region database supporting sub-second cross-region storage replication and rapid failover.",
  "Cost Explorer": "AWS Cost Explorer: Interactive analytics tool to inspect historical spend, service breakdowns, and 12-month forecasts.",
  "AWS Budgets": "AWS Budgets: Proactive spending/usage guardrails that fire SNS/email alerts and optional actions when thresholds approach.",
  "Savings Plans": "AWS Savings Plans: Flexible 1- or 3-year hourly spend commitments yielding up to 72% savings over On-Demand compute.",
  "Spot Instances": "Amazon EC2 Spot Instances: Spare EC2 compute capacity offered at up to 90% off for fault-tolerant, stateless workloads.",
  "Instance Scheduler": "AWS Instance Scheduler: Automated solution starting and stopping EC2 and RDS instances on business-hour schedules.",
  WAF: "AWS WAF: Layer-7 Web Application Firewall inspecting HTTP payloads to block SQL injection, XSS, and scraper bots.",
  "Shield Advanced": "AWS Shield Advanced: Managed Layer 3/4/7 DDoS protection with 24/7 DDoS Response Team (DRT) support and cost protection.",
  CloudFront: "Amazon CloudFront: Global Edge CDN accelerating static/dynamic delivery and shielding origin infrastructure.",
  "Security Groups": "Security Groups: Stateful virtual firewalls attached to ENIs/instances — return traffic for allowed inbound connections is auto-permitted.",
  "Route 53": "Amazon Route 53: Highly available cloud DNS service with domain registration, health checks, and traffic routing policies.",
  Lambda: "AWS Lambda: Event-driven serverless compute executing functions on demand with zero server provisioning.",
  "API Gateway": "Amazon API Gateway: Fully managed edge service to publish, secure, monitor, and throttle REST/HTTP/WebSocket APIs.",
  DynamoDB: "Amazon DynamoDB: Serverless NoSQL key-value/document database offering single-digit millisecond latency at any scale.",
  S3: "Amazon S3: Durable object storage (11 nines) with lifecycle tiering, versioning, and static website or Origin Access Control support.",
  CloudWatch: "Amazon CloudWatch: Unified observability service collecting metrics, logs, alarms, and automated remediation triggers.",
  "Shared Responsibility": "Shared Responsibility Model: AWS secures 'OF' the cloud (hardware, global infra); customer secures 'IN' the cloud (OS, IAM, encryption).",
  "AWS Artifact": "AWS Artifact: Self-service portal providing on-demand access to AWS SOC/ISO/PCI compliance reports and agreements.",
  "Guest OS": "Guest Operating System: OS running inside an EC2 virtual machine — patching and hardening belong strictly to the customer.",
  Infrastructure: "Physical/Global Infrastructure: AWS Regions, Availability Zones, and Edge Locations managed and secured by AWS.",
  Encryption: "Data Encryption: Protecting data at rest (KMS) and in transit (TLS), configured and governed by the customer.",
  VPC: "Amazon VPC: Logically isolated virtual network inside AWS with custom CIDR ranges, subnets, route tables, and gateways.",
  "Private Subnet": "Private Subnet: VPC subnet with no direct route to an Internet Gateway, isolating backend apps and databases.",
  "NAT Gateway": "NAT Gateway: Managed gateway in a public subnet letting private subnet instances initiate outbound internet traffic safely.",
  "Internet Gateway": "Internet Gateway: Horizontally scaled VPC component enabling public internet ingress and egress for public subnets.",
  "Network ACL": "Network ACL: Stateless subnet-level firewall evaluating explicit numbered Allow/Deny rules for both inbound and outbound traffic.",
};

const INITIAL_ROADMAP_ITEMS = [
  {
    id: "rm-1",
    phase: "Phase 1: Core Fundamentals",
    title: "AWS Cloud Concepts & Economics",
    description:
      "Learn the Cloud value proposition, Shared Responsibility boundaries, and the six pillars of the AWS Well-Architected Framework.",
    targetHours: "6 Hours",
    completed: true,
    resources: ["AWS Cloud Practitioner Essentials digital course", "Pillars of Well-Architected PDF"],
  },
  {
    id: "rm-2",
    phase: "Phase 1: Core Fundamentals",
    title: "Core Services: Compute & Network",
    description:
      "Understand virtual servers (EC2), auto-scaling containers (ECS/Fargate), and building isolated secure subnets (VPC).",
    targetHours: "8 Hours",
    completed: true,
    resources: ["Hands-on lab: Launch a free-tier EC2 instance", "VPC architectural cheat sheet"],
  },
  {
    id: "rm-3",
    phase: "Phase 2: Data & Threat Management",
    title: "AWS Storage Ecosystem & Glacier",
    description:
      "Differentiate block storage (EBS) from network file storage (EFS), object store (S3), and cold archival tiers.",
    targetHours: "5 Hours",
    completed: false,
    resources: ["S3 Lifecycle Rules configurations", "Glacier retrieval speed comparison guide"],
  },
  {
    id: "rm-4",
    phase: "Phase 2: Data & Threat Management",
    title: "Identity & Parameter Security",
    description: "Build IAM Policies, attach Roles to instances, and use KMS for envelope data encryption.",
    targetHours: "7 Hours",
    completed: false,
    resources: ["IAM Policy Simulator training", "Principle of Least Privilege documentation"],
  },
  {
    id: "rm-5",
    phase: "Phase 3: Cost & Mastery",
    title: "Financial Governance & Billing",
    description:
      "Configure AWS Budgets alerts, review Cost Explorer forecasting, and understand Support tiers (Developer vs. Enterprise).",
    targetHours: "4 Hours",
    completed: false,
    resources: ["AWS Cost Anomaly Detection setup guide", "AWS Support plan matrix summary"],
  },
  {
    id: "rm-6",
    phase: "Phase 3: Cost & Mastery",
    title: "Exam Trick Simulator & Speed Drills",
    description:
      "Run 65 targeted practitioner trick questions repeatedly to recognize linguistic distractors and trap keywords.",
    targetHours: "5 Hours",
    completed: false,
    resources: ["Active recall practice inside our Companion app", "65-question randomized practice sets"],
  },
];

interface TechnicalInterviewSimulatorProps {
  user?: User | null;
  aiModelMode?: "fast" | "expert";
  flashcards?: Flashcard[];
  questions?: TrickQuestion[];
  studyHistory?: { [key: string]: "known" | "review" | null };
  quizHistory?: { [key: string]: boolean };
  readinessScore?: number;
  honeState?: any;
  onSaveHoneState?: (state: any) => void;
  onLaunchProfessorDrill?: (intent: Omit<ProfessorDrillIntent, "id" | "createdAt">) => void;
  onNavigateToTab?: (tab: string, domainId?: string) => void;
}

export const TechnicalInterviewSimulator: React.FC<TechnicalInterviewSimulatorProps> = ({
  user,
  aiModelMode = "expert",
  flashcards = [],
  questions = [],
  studyHistory = {},
  quizHistory = {},
  readinessScore = 0,
  honeState,
  onSaveHoneState,
  onLaunchProfessorDrill,
  onNavigateToTab,
}) => {
  const { dispatchStudyEvent } = useAgentWorkforce();
  const { playLesson, currentLesson, isPlaying: isAudioPlaying, isLoading: isAudioLoading } = useAudioLesson();

  const [activeSubTab, setActiveSubTab] = useState<"interview" | "pathway" | "roadmap">("interview");

  // Interview Simulator States
  const [selectedInterviewer, setSelectedInterviewer] = useState<Interviewer>(INTERVIEWERS[0]);
  const [selectedScenario, setSelectedScenario] = useState<InterviewScenario>(SCENARIOS[0]);
  const [userResponse, setUserResponse] = useState<string>("");
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [isTranscribing, setIsTranscribing] = useState<boolean>(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [evalNotice, setEvalNotice] = useState<string | null>(null);
  const [hasSubmitted, setHasSubmitted] = useState<boolean>(false);
  const [scorecard, setScorecard] = useState<ScorecardResult | null>(null);
  const [showHints, setShowHints] = useState<boolean>(false);
  const [isSavingSession, setIsSavingSession] = useState<boolean>(false);
  const [sessionSaved, setSessionSaved] = useState<boolean>(false);
  const [mintedFeedback, setMintedFeedback] = useState<string | null>(null);

  // Socratic Follow-up Turn states
  const [followUpTurn, setFollowUpTurn] = useState<HoneFollowUpTurn | null>(null);
  const [isProbingFollowUp, setIsProbingFollowUp] = useState<boolean>(false);

  // Interactive Boardroom States
  const [isInterviewActive, setIsInterviewActive] = useState<boolean>(false);
  const [difficultyMode, setDifficultyMode] = useState<"Easy" | "Medium" | "Hard">("Medium");
  const [currentScenarioIndex, setCurrentScenarioIndex] = useState<number>(0);
  const [sessionScenarios, setSessionScenarios] = useState<InterviewScenario[]>([]);
  const [sessionScorecards, setSessionScorecards] = useState<ScorecardResult[]>([]);
  const [sessionTranscripts, setSessionTranscripts] = useState<string[]>([]);
  const [isTimerRunning, setIsTimerRunning] = useState<boolean>(false);
  const [sessionTimer, setSessionTimer] = useState<number>(0);

  // Active Session Resume State
  const [activeSessionDoc, setActiveSessionDoc] = useState<ActiveInterviewSessionDoc | null>(null);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [isEvaluating, setIsEvaluating] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  // Check Firestore for active session upon user login
  useEffect(() => {
    if (user?.uid) {
      getMostRecentActiveInterviewSession(user.uid)
        .then((docData) => {
          if (docData && docData.status === "active") {
            setActiveSessionDoc(docData);
          } else {
            setActiveSessionDoc(null);
          }
        })
        .catch(() => {});
    } else {
      setActiveSessionDoc(null);
    }
  }, [user]);

  useEffect(() => {
    if (isInterviewActive && user?.uid && currentSessionId) {
      saveActiveInterviewSessionState(user.uid, currentSessionId, {
        status: "active",
        scenarioId: selectedScenario.id,
        currentScenarioIndex,
        userResponse,
        scorecards: sessionScorecards,
        transcripts: sessionTranscripts,
        difficultyMode,
      });
    }
  }, [
    isInterviewActive,
    currentScenarioIndex,
    userResponse,
    sessionScorecards,
    sessionTranscripts,
    user,
    currentSessionId,
    selectedScenario.id,
    difficultyMode,
  ]);

  const handleResumeActiveInterviewSession = () => {
    if (!activeSessionDoc) return;
    setCurrentSessionId(activeSessionDoc.sessionId);
    setDifficultyMode(activeSessionDoc.difficultyMode || "Medium");

    const targetScenario =
      SCENARIOS.find((s) => s.id === activeSessionDoc.scenarioId) ||
      SCENARIOS[activeSessionDoc.currentScenarioIndex || 0] ||
      SCENARIOS[0];
    setSelectedScenario(targetScenario);
    setSessionScenarios([targetScenario]);
    setCurrentScenarioIndex(activeSessionDoc.currentScenarioIndex || 0);
    setUserResponse(activeSessionDoc.userResponse || "");
    setSessionScorecards(activeSessionDoc.scorecards || []);
    setSessionTranscripts(activeSessionDoc.transcripts || []);

    setIsInterviewActive(true);
    setIsTimerRunning(true);
    setActiveSessionDoc(null);
  };

  const handleDismissActiveInterviewSession = () => {
    if (user?.uid && activeSessionDoc?.sessionId) {
      markInterviewSessionCompleted(user.uid, activeSessionDoc.sessionId);
    }
    setActiveSessionDoc(null);
  };

  useEffect(() => {
    let interval: any = null;
    if (isTimerRunning) {
      interval = setInterval(() => {
        setSessionTimer((prev) => prev + 1);
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isTimerRunning]);

  // Roadmap State persistence via Cloud SQL or localStorage
  const [roadmapItems, setRoadmapItems] = useState(INITIAL_ROADMAP_ITEMS);

  useEffect(() => {
    if (user) {
      getRoadmapFromCloud()
        .then((items) => {
          setRoadmapItems(items || INITIAL_ROADMAP_ITEMS);
        })
        .catch(() => {
          setRoadmapItems(INITIAL_ROADMAP_ITEMS);
        });
    } else {
      try {
        const saved = localStorage.getItem("aws_roadmap_items_v1");
        if (saved) setRoadmapItems(JSON.parse(saved));
      } catch {}
    }
  }, [user]);

  const handleSaveSession = async () => {
    if (!auth.currentUser || !scorecard) return;
    setIsSavingSession(true);
    try {
      const sessionId = currentSessionId || `session-${Date.now()}`;
      await saveInterviewSessionToCloud(auth.currentUser.uid, sessionId, {
        scenarioId: selectedScenario.id,
        transcript: userResponse,
        scorecard,
        createdAt: new Date().toISOString(),
      });
      setSessionSaved(true);
    } catch (error) {
      console.error(error);
    } finally {
      setIsSavingSession(false);
    }
  };

  const toggleRoadmapItem = async (id: string) => {
    triggerHaptic("light");
    const newItems = roadmapItems.map((item: any) =>
      item.id === id ? { ...item, completed: !item.completed } : item
    );
    setRoadmapItems(newItems);

    if (user) {
      await saveRoadmapToCloud(newItems);
    } else {
      try {
        localStorage.setItem("aws_roadmap_items_v1", JSON.stringify(newItems));
      } catch {}
    }
  };

  const resetInterviewState = () => {
    setUserResponse("");
    setHasSubmitted(false);
    setScorecard(null);
    setShowHints(false);
    setSessionSaved(false);
    setFollowUpTurn(null);
    setVoiceError(null);
    setEvalNotice(null);
    setMintedFeedback(null);
  };

  const handleSuggestPhrase = (phrase: string) => {
    triggerHaptic("light");
    setUserResponse((prev) => (prev ? `${prev} ${phrase}` : phrase));
  };

  // Real Microphone Capture -> /api/audio/transcribe
  const startVoiceAnswer = async () => {
    setVoiceError(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setVoiceError("Microphone recording is not supported in this browser. Type your answer or insert a sample draft.");
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : MediaRecorder.isTypeSupported("audio/mp4")
        ? "audio/mp4"
        : "";
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      audioChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const recordedBlob = new Blob(audioChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        await transcribeRecordedAnswer(recordedBlob);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      triggerHaptic("medium");
    } catch {
      setVoiceError("Microphone permission denied or unavailable. Allow mic access or type/insert a draft below.");
    }
  };

  const stopVoiceAnswer = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const transcribeRecordedAnswer = async (blob: Blob) => {
    setIsTranscribing(true);
    try {
      const base64: string = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const str = String(reader.result || "");
          resolve(str.includes(",") ? str.split(",")[1] : str);
        };
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });

      const res = await fetch("/api/audio/transcribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ audioBase64: base64, mimeType: blob.type || "audio/webm" }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || "Transcription unavailable");
      }
      const text = (data.text || "").trim();
      if (!text) {
        setVoiceError("No clear speech was detected. Try speaking closer to your microphone.");
        return;
      }
      setUserResponse((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text));
    } catch (err: any) {
      setVoiceError(err?.message || "Could not transcribe voice input right now.");
    } finally {
      setIsTranscribing(false);
    }
  };

  const handleInsertSampleDraft = () => {
    triggerHaptic("light");
    const sampleDrafts: Record<string, string> = {
      "sc-1":
        "To resolve seasonal database bottlenecks, I would migrate to Amazon Aurora with Multi-AZ failover enabled for high availability. I would attach Read Replicas to absorb heavy read traffic and place Amazon ElastiCache in front of repetitive queries, backed by Auto Scaling for the compute tier.",
      "sc-2":
        "Hardcoding Access Keys on EC2 creates severe credential risk. Instead, I would attach an IAM Role via an instance profile following the Principle of Least Privilege with a scoped IAM Policy granting only required S3 and SQS actions, ensuring AWS issues short-lived Temporary Credentials.",
      "sc-3":
        "To satisfy under-10-minute RPO and under-15-minute RTO, I recommend a Multi-Region Warm Standby deployment rather than cold Pilot Light. Route 53 Failover routing with active health checks shifts traffic automatically while Aurora Global Database replicates writes in sub-second latency.",
      "sc-4":
        "I would inspect spending trends in AWS Cost Explorer and establish proactive AWS Budgets threshold alerts. To stop idle weekend compute, I would deploy AWS Instance Scheduler, move fault-tolerant dev jobs to Spot Instances, and cover steady baseline usage with Savings Plans.",
      "sc-5":
        "I would route global edge traffic through Amazon Route 53 and Amazon CloudFront, protected by AWS Shield Advanced against Layer 3/4 floods. At Layer 7, AWS WAF blocks scraper bots and SQLi payloads, while origin VPC Security Groups accept traffic strictly from CloudFront.",
      "sc-6":
        "For zero-admin serverless scale, I would expose endpoints using Amazon API Gateway connected to AWS Lambda functions. Persistent state belongs in Amazon DynamoDB for millisecond NoSQL latency, static web assets in Amazon S3, and operational telemetry in Amazon CloudWatch.",
      "sc-7":
        "Under the AWS Shared Responsibility Model, AWS secures 'OF' the cloud—physical data centers and global infrastructure. The customer secures 'IN' the cloud by patching the Guest OS, managing firewalls, and configuring KMS Encryption, while downloading compliance attestations from AWS Artifact.",
      "sc-8":
        "I would create an isolated Amazon VPC spanning multiple Availability Zones with Public Subnets for load balancers behind an Internet Gateway, and Private Subnets for application servers and databases. Private app servers reach patches via a NAT Gateway, guarded by Security Groups and Network ACLs.",
    };
    setUserResponse(sampleDrafts[selectedScenario.id] || sampleDrafts["sc-1"]);
  };

  // Play Spoken Prompt / Feedback via AudioLessonContext
  const promptLessonId = `hone-prompt-${selectedScenario.id}`;
  const isPromptPlaying = currentLesson?.id === promptLessonId && isAudioPlaying;
  const isPromptLoading = currentLesson?.id === promptLessonId && isAudioLoading;

  const handlePlayPrompt = () => {
    triggerHaptic("light");
    playLesson(
      {
        id: promptLessonId,
        title: `${selectedInterviewer.name}: ${selectedScenario.title}`,
        module: "HONE Spoken Interviewer",
        subtitle: selectedScenario.domain,
        text: `${selectedInterviewer.name}, ${selectedInterviewer.role}. Here is your scenario: ${selectedScenario.question}`,
      },
      { toggleIfSame: true }
    );
  };

  // Live Socratic Follow-up Probe (/api/gemini/hone-interview-turn)
  const handleRunFollowUpProbe = async () => {
    if (!userResponse.trim()) return;
    triggerHaptic("medium");
    setIsProbingFollowUp(true);
    try {
      const res = await fetch("/api/gemini/hone-interview-turn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scenarioId: selectedScenario.id,
          scenarioTitle: selectedScenario.title,
          scenarioQuestion: selectedScenario.question,
          interviewerName: selectedInterviewer.name,
          interviewerRole: selectedInterviewer.role,
          candidateTranscript: userResponse,
          difficultyMode,
          requiredKeywords: selectedScenario.requiredKeywords,
        }),
      });
      if (!res.ok) throw new Error("Failed to generate follow-up");
      const data = (await res.json()) as HoneFollowUpTurn;
      setFollowUpTurn(data);
    } catch {
      const missing = selectedScenario.requiredKeywords.filter(
        (kw) => !userResponse.toLowerCase().includes(kw.toLowerCase())
      );
      setFollowUpTurn({
        followUpQuestion:
          missing.length > 0
            ? `Good start. Before we finalize your architecture, how would you incorporate ${missing.slice(0, 2).join(" and ")} to harden this design under load?`
            : `Strong coverage of core services. What trade-off between cost and resilience stands out most in your ${selectedScenario.title} design?`,
        detectedStrengths: selectedScenario.requiredKeywords
          .filter((kw) => userResponse.toLowerCase().includes(kw.toLowerCase()))
          .slice(0, 3),
        targetedGapHint:
          missing.length > 0
            ? `Address ${missing[0]} explicitly in your follow-up answer.`
            : "Tie your architecture back to Well-Architected Reliability and Cost Optimization.",
        recommendedProfessorTopic: selectedScenario.title,
        generatedAt: new Date().toISOString(),
      });
    } finally {
      setIsProbingFollowUp(false);
    }
  };

  // Boardroom evaluation
  const handleEvaluateResponse = async () => {
    if (!userResponse.trim()) return;
    triggerHaptic("medium");
    setIsEvaluating(true);
    setEvalNotice(null);
    try {
      const prompt = `You are an expert AWS technical interviewer: ${selectedInterviewer.name}, a ${selectedInterviewer.role}.
Tone: ${selectedInterviewer.tone}
Scenario: ${selectedScenario.question}
Expected Keywords: ${selectedScenario.requiredKeywords.join(", ")}
Chosen Difficulty Mode: ${difficultyMode}

User Response:
"${userResponse}"

Evaluate the user's response strictly out of 100 on AWS architecture correctness, security, best practices, and communication.`;

      const apiResponse = await fetch("/api/gemini/evaluate-interview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt,
          aiModelMode,
          systemInstruction:
            "You are an elite AWS solutions architect evaluating a candidate. Be precise and provide deep Socratic architectural analysis. Output strictly as JSON.",
          responseSchema: {
            type: "OBJECT",
            properties: {
              matchPercent: { type: "INTEGER" },
              grade: { type: "STRING", enum: ["Exemplary", "Proficient", "Developing", "Needs Review"] },
              foundKeywords: { type: "ARRAY", items: { type: "STRING" } },
              missingKeywords: { type: "ARRAY", items: { type: "STRING" } },
              interviewerFeedback: { type: "STRING" },
              rubricScores: {
                type: "OBJECT",
                properties: {
                  accuracy: { type: "INTEGER" },
                  communication: { type: "INTEGER" },
                  bestPractices: { type: "INTEGER" },
                  businessValue: { type: "INTEGER" },
                },
                required: ["accuracy", "communication", "bestPractices", "businessValue"],
              },
            },
            required: [
              "matchPercent",
              "grade",
              "foundKeywords",
              "missingKeywords",
              "interviewerFeedback",
              "rubricScores",
            ],
          },
        }),
      });

      const response = await apiResponse.json().catch(() => ({}));
      if (!apiResponse.ok) {
        throw new Error(response?.error || `HTTP ${apiResponse.status}: Failed to reach live AI evaluator`);
      }

      if (typeof response?.text !== "string" || !response.text.trim()) {
        throw new Error("Empty evaluation payload returned from AI service");
      }

      const result = JSON.parse(response.text) as ScorecardResult;
      if (
        typeof result?.matchPercent !== "number" ||
        typeof result?.grade !== "string" ||
        !Array.isArray(result?.foundKeywords) ||
        !Array.isArray(result?.missingKeywords) ||
        typeof result?.interviewerFeedback !== "string" ||
        !result?.rubricScores ||
        typeof result.rubricScores.accuracy !== "number"
      ) {
        throw new Error("AI evaluator returned an unexpected scorecard format");
      }

      setScorecard(result);
      setHasSubmitted(true);
      addXP(result.matchPercent >= 65 ? 40 : 20, `HONE Interview · ${selectedScenario.title}`);
      dispatchStudyEvent({
        sourceTab: "hone",
        domainId: selectedScenario.domainId,
        topic: `Boardroom: ${selectedScenario.title}`,
        outcome: result.matchPercent >= 65 ? "correct" : "review",
      });
    } catch (err: any) {
      const reason =
        err instanceof Error && err.message
          ? err.message
          : "Live AI evaluation timed out or was unavailable.";
      console.warn("HONE live interview eval failed, using local rubric fallback:", reason);
      fallbackEvaluateResponse(reason);
    } finally {
      setIsEvaluating(false);
    }
  };

  const fallbackEvaluateResponse = (fallbackReason?: string) => {
    const responseLower = userResponse.toLowerCase();
    const foundKeywords = selectedScenario.requiredKeywords.filter((kw) =>
      responseLower.includes(kw.toLowerCase())
    );
    const missingKeywords = selectedScenario.requiredKeywords.filter(
      (kw) => !responseLower.includes(kw.toLowerCase())
    );

    let matchPercent = Math.round((foundKeywords.length / selectedScenario.requiredKeywords.length) * 100);
    if (difficultyMode === "Easy") matchPercent = Math.min(100, matchPercent + 15);
    else if (difficultyMode === "Hard" && missingKeywords.length > 0) {
      matchPercent = Math.max(0, matchPercent - 15);
    }

    const accuracy = Math.min(100, Math.max(30, matchPercent + (difficultyMode === "Easy" ? 10 : -5)));
    let communication = Math.min(100, userResponse.length > 150 ? 95 : userResponse.length > 70 ? 75 : 50);
    if (difficultyMode === "Easy") communication = Math.min(100, communication + 10);
    const bestPractices = matchPercent >= 80 ? 96 : matchPercent >= 50 ? 78 : 55;
    const businessValue =
      responseLower.includes("cost") ||
      responseLower.includes("failover") ||
      responseLower.includes("temporary") ||
      responseLower.includes("serverless")
        ? 92
        : 68;

    let grade: ScorecardResult["grade"] = "Needs Review";
    if (matchPercent >= 85) grade = "Exemplary";
    else if (matchPercent >= 65) grade = "Proficient";
    else if (matchPercent >= 45) grade = "Developing";

    const feedback =
      missingKeywords.length === 0
        ? `Strong executive walkthrough. You addressed every core architectural guardrail for ${selectedScenario.title}.`
        : `Solid foundation (${matchPercent}% keyword match). Strengthen your architecture by explicitly integrating ${missingKeywords.join(", ")}.`;

    setEvalNotice(
      fallbackReason
        ? `Live AI evaluation unavailable (${fallbackReason}). Showing local architectural keyword rubric.`
        : "Showing local architectural keyword rubric."
    );
    setScorecard({
      matchPercent,
      grade,
      foundKeywords,
      missingKeywords,
      interviewerFeedback: feedback,
      rubricScores: { accuracy, communication, bestPractices, businessValue },
    });
    setHasSubmitted(true);
    addXP(matchPercent >= 65 ? 35 : 15, `HONE Interview · ${selectedScenario.title}`);
    dispatchStudyEvent({
      sourceTab: "hone",
      domainId: selectedScenario.domainId,
      topic: `Boardroom: ${selectedScenario.title}`,
      outcome: matchPercent >= 65 ? "correct" : "review",
    });
  };

  const handleMintMissingKeywords = (keywords: string[]) => {
    if (keywords.length === 0) return;
    triggerHaptic("medium");
    keywords.forEach((kw) => {
      mintCustomFlashcardRecord({
        domainId: selectedScenario.domainId,
        question: `HONE Interview Gap (${selectedScenario.title}): Why is ${kw} critical here?`,
        answer: VOCAB_DEFINITIONS[kw] || `${kw}: Essential AWS capability for ${selectedScenario.title}.`,
        awsTip: selectedScenario.optimalResponseStructure,
        difficulty: "Medium",
      });
    });
    setMintedFeedback(`Minted ${keywords.length} missed term${keywords.length > 1 ? "s" : ""} into your FSRS Active Recall deck.`);
    setTimeout(() => setMintedFeedback(null), 3500);
  };

  const totalRoadmapCount = roadmapItems.length || 1;
  const completedRoadmapCount = roadmapItems.filter((i: any) => i.completed).length;
  const roadmapPercent = Math.round((completedRoadmapCount / totalRoadmapCount) * 100);

  return (
    <div className="space-y-6 pb-12">
      {/* Resume Active Session Banner */}
      {activeSessionDoc && !isInterviewActive && (
        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Play className="w-4 h-4 fill-current" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-sm text-amber-800 dark:text-amber-300">
                  Unfinished Boardroom Session Ready
                </span>
                <span className="text-[11px] font-mono font-bold px-2 py-0.5 bg-amber-500 text-slate-950 rounded-md">
                  {activeSessionDoc.difficultyMode} Mode
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                Saved at{" "}
                {new Date(activeSessionDoc.updatedAt || activeSessionDoc.createdAt).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })}{" "}
                · Scenario #{(activeSessionDoc.currentScenarioIndex || 0) + 1}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
            <button
              type="button"
              onClick={handleDismissActiveInterviewSession}
              className="min-h-[44px] px-3.5 text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white font-bold cursor-pointer"
            >
              Start Fresh
            </button>
            <button
              type="button"
              onClick={handleResumeActiveInterviewSession}
              className="min-h-[44px] px-4 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Resume Session</span>
            </button>
          </div>
        </div>
      )}

      {/* Top Studio Header & Sub-Tab Switcher */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
            HONE Spoken Studio · Socratic AI Professor Loop · FSRS Active Recall
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <Briefcase className="w-5 h-5 text-amber-500" />
            HONE Interview Prep & Pathway Studio
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            Speak your AWS architecture solutions aloud, handle live Socratic follow-up probes, and sync your certification pathway.
          </p>
        </div>

        {/* 3-Tab Unified Switcher */}
        <div className="flex flex-wrap bg-slate-100 dark:bg-slate-950 p-1 rounded-xl border border-slate-200 dark:border-slate-800 gap-1 shrink-0 w-full lg:w-auto">
          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              setActiveSubTab("interview");
            }}
            className={`min-h-[44px] flex-1 lg:flex-initial px-3.5 py-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              activeSubTab === "interview"
                ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <Video className="w-4 h-4" />
            <span>Spoken AI Interviewer</span>
          </button>
          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              setActiveSubTab("pathway");
            }}
            className={`min-h-[44px] flex-1 lg:flex-initial px-3.5 py-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              activeSubTab === "pathway"
                ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <Compass className="w-4 h-4" />
            <span>HONE Pathway</span>
          </button>
          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              setActiveSubTab("roadmap");
            }}
            className={`min-h-[44px] flex-1 lg:flex-initial px-3.5 py-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              activeSubTab === "roadmap"
                ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <Map className="w-4 h-4" />
            <span>Checklist Roadmap</span>
          </button>
        </div>
      </div>

      {/* Tab Content */}
      {activeSubTab === "pathway" ? (
        <HonePathwayView
          user={user}
          flashcards={flashcards}
          questions={questions}
          studyHistory={studyHistory}
          quizHistory={quizHistory}
          readinessScore={readinessScore}
          onNavigateToTab={onNavigateToTab || (() => {})}
          onSwitchToSpoken={() => setActiveSubTab("interview")}
          onLaunchProfessorDrill={onLaunchProfessorDrill}
          savedState={honeState}
          onSaveState={onSaveHoneState}
        />
      ) : activeSubTab === "interview" ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Stage & Drafting (8 cols) */}
          <div className="lg:col-span-8 space-y-6">
            {/* Spoken Interviewer Video Stage */}
            <div className="bg-slate-900 rounded-2xl border border-slate-800 shadow-lg relative min-h-[420px] flex flex-col justify-between p-5 sm:p-6 overflow-hidden">
              {/* Header Bar */}
              <div className="flex flex-wrap justify-between items-center gap-2 z-10">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 bg-slate-950 text-emerald-400 border border-slate-700 font-mono text-[11px] font-bold rounded-lg">
                    BOARDROOM AUDIO READY
                  </span>
                  <div className="inline-flex rounded-lg border border-slate-700 bg-slate-950 p-0.5">
                    {(["Easy", "Medium", "Hard"] as const).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setDifficultyMode(lvl)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                          difficultyMode === lvl
                            ? "bg-amber-500 text-slate-950"
                            : "text-slate-400 hover:text-white"
                        }`}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                </div>

                {isTimerRunning && (
                  <span className="text-xs font-mono tabular-nums text-amber-400 bg-slate-950 px-2.5 py-1 rounded-lg border border-slate-800">
                    {Math.floor(sessionTimer / 60)}:{String(sessionTimer % 60).padStart(2, "0")}
                  </span>
                )}
              </div>

              {/* Interviewer Portrait */}
              <div className="flex flex-col items-center justify-center py-6 z-10 text-center space-y-3">
                <div className="relative">
                  <div
                    className={`w-24 h-24 ${selectedInterviewer.avatarBg} rounded-full flex items-center justify-center text-4xl shadow-md border-4 border-slate-800 relative z-10`}
                  >
                    {selectedInterviewer.emoji}
                    {isRecording && (
                      <span className="absolute -bottom-1 -right-1 w-8 h-8 bg-rose-500 text-white rounded-full flex items-center justify-center border-2 border-slate-900 shadow-md">
                        <Mic className="w-4 h-4" />
                      </span>
                    )}
                  </div>
                </div>

                <div className="space-y-1">
                  <h3 className="font-extrabold text-white text-lg tracking-tight">
                    {selectedInterviewer.name}
                  </h3>
                  <p className="text-amber-400 text-xs font-mono font-bold uppercase tracking-wider">
                    {selectedInterviewer.role}
                  </p>
                  <p className="text-xs text-slate-400">
                    Focus: <span className="text-slate-200 font-semibold">{selectedInterviewer.focusArea}</span>
                  </p>
                </div>
              </div>

              {/* Spoken Question Prompt Box */}
              <div className="bg-slate-950/95 border border-slate-800 p-4 rounded-xl z-10 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-mono uppercase font-bold text-slate-400 tracking-wider">
                    {selectedScenario.domain} · {selectedScenario.difficulty}
                  </span>
                  <button
                    type="button"
                    onClick={handlePlayPrompt}
                    className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                      isPromptPlaying
                        ? "bg-amber-500 text-slate-950"
                        : "bg-slate-800 hover:bg-slate-700 text-white border border-slate-700"
                    }`}
                  >
                    {isPromptLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : isPromptPlaying ? (
                      <Pause className="w-4 h-4" />
                    ) : (
                      <Volume2 className="w-4 h-4 text-amber-400" />
                    )}
                    <span>{isPromptPlaying ? "Pause Prompt" : "Play Spoken Prompt"}</span>
                  </button>
                </div>

                <p className="text-xs sm:text-sm text-slate-100 font-semibold leading-relaxed">
                  "{selectedScenario.question}"
                </p>
              </div>
            </div>

            {/* Spoken / Written Response Area */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 rounded-2xl shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-extrabold text-slate-900 dark:text-white text-sm sm:text-base">
                    Your Architectural Response
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Record your spoken walkthrough with the microphone or draft your structured answer below.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={isRecording ? stopVoiceAnswer : startVoiceAnswer}
                    disabled={hasSubmitted || isTranscribing}
                    className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all disabled:opacity-50 ${
                      isRecording
                        ? "bg-rose-600 hover:bg-rose-500 text-white"
                        : "bg-amber-500 hover:bg-amber-400 text-slate-950"
                    }`}
                  >
                    {isTranscribing ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Transcribing...</span>
                      </>
                    ) : isRecording ? (
                      <>
                        <Square className="w-3.5 h-3.5 fill-current" />
                        <span>Stop & Transcribe</span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-4 h-4" />
                        <span>Speak Answer</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleInsertSampleDraft}
                    disabled={hasSubmitted}
                    className="min-h-[44px] px-3 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer disabled:opacity-50"
                  >
                    Sample Draft
                  </button>

                  <button
                    type="button"
                    onClick={resetInterviewState}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer"
                    title="Reset Response"
                    aria-label="Reset Response"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {voiceError && (
                <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
                  {voiceError}
                </div>
              )}

              <textarea
                value={userResponse}
                onChange={(e) => setUserResponse(e.target.value)}
                placeholder="Speak via 'Speak Answer' or type your AWS architecture solution here (mention specific services, security guardrails, and resilience trade-offs)..."
                className="w-full min-h-[140px] text-xs sm:text-sm p-4 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 focus:border-amber-500 focus:outline-hidden rounded-xl leading-relaxed"
                disabled={hasSubmitted}
              />

              {/* Keyword Helper Chips */}
              <div className="space-y-2">
                <span className="text-[11px] font-mono font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                  Target Vocabulary (Tap to Append):
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {selectedScenario.requiredKeywords.map((kw) => {
                    const isContained = userResponse.toLowerCase().includes(kw.toLowerCase());
                    return (
                      <button
                        key={kw}
                        type="button"
                        onClick={() => handleSuggestPhrase(kw)}
                        disabled={hasSubmitted}
                        className={`min-h-[36px] text-xs font-mono px-3 py-1 rounded-lg border transition-all cursor-pointer ${
                          isContained
                            ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 font-bold"
                            : "bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-amber-400"
                        }`}
                      >
                        {isContained ? "✓ " : "+ "}
                        {kw}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Hints Toggle */}
              {!hasSubmitted && (
                <div>
                  <button
                    type="button"
                    onClick={() => setShowHints(!showHints)}
                    className="min-h-[40px] text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1.5 cursor-pointer"
                  >
                    <HelpCircle className="w-4 h-4" />
                    <span>{showHints ? "Hide Guidance Hints" : "Need Architectural Hints?"}</span>
                  </button>

                  {showHints && (
                    <div className="mt-2 p-4 bg-sky-50/70 dark:bg-sky-950/20 border border-sky-200 dark:border-sky-800/70 rounded-xl space-y-2">
                      <span className="text-[11px] font-mono uppercase font-bold text-sky-700 dark:text-sky-400 tracking-wider flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5" />
                        Well-Architected Guidance
                      </span>
                      <ul className="space-y-1.5">
                        {selectedScenario.helperTips.map((tip, idx) => (
                          <li key={idx} className="text-xs text-slate-700 dark:text-slate-200 flex gap-2">
                            <span className="text-sky-500 font-bold">•</span>
                            <span className="leading-snug">{tip}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* Live Socratic Follow-up Probe Panel */}
              {followUpTurn && (
                <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/20 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5" />
                      Live Socratic Follow-Up Probe · {selectedInterviewer.name}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        playLesson({
                          id: `hone-followup-${selectedScenario.id}`,
                          title: `Follow-up: ${selectedScenario.title}`,
                          module: "HONE Spoken Interviewer",
                          text: followUpTurn.followUpQuestion,
                        })
                      }
                      className="min-h-[36px] px-3 py-1 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5 cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-amber-500" />
                      <span>Hear Follow-Up</span>
                    </button>
                  </div>

                  <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white leading-relaxed">
                    "{followUpTurn.followUpQuestion}"
                  </p>

                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    <strong>Targeted Focus:</strong> {followUpTurn.targetedGapHint}
                  </div>
                </div>
              )}

              {/* Action Trigger Row */}
              <div className="flex flex-wrap justify-between items-center pt-3 border-t border-slate-100 dark:border-slate-800 gap-3">
                {!hasSubmitted ? (
                  <>
                    <button
                      type="button"
                      onClick={handleRunFollowUpProbe}
                      disabled={!userResponse.trim() || isProbingFollowUp}
                      className="min-h-[44px] px-4 py-2 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-950/50 text-amber-800 dark:text-amber-300 text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      {isProbingFollowUp ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <MessageSquare className="w-4 h-4" />
                      )}
                      <span>{isProbingFollowUp ? "Generating Follow-Up..." : "Get Socratic Follow-Up Probe"}</span>
                    </button>

                    <motion.button
                      whileTap={{ scale: 0.97 }}
                      onClick={handleEvaluateResponse}
                      disabled={!userResponse.trim() || isEvaluating}
                      className="min-h-[44px] px-5 py-2.5 bg-slate-900 dark:bg-amber-500 hover:opacity-90 text-white dark:text-slate-950 text-xs font-bold rounded-xl flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      {isEvaluating ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Auditing Architecture...</span>
                        </>
                      ) : (
                        <>
                          <span>Submit for Final Assessment</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </motion.button>
                  </>
                ) : (
                  <div className="flex flex-wrap items-center justify-end gap-2.5 w-full">
                    <button
                      type="button"
                      onClick={handleSaveSession}
                      disabled={isSavingSession || sessionSaved || !auth.currentUser}
                      className="min-h-[44px] px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      <Save className="w-4 h-4" />
                      <span>{isSavingSession ? "Saving..." : sessionSaved ? "Saved to Cloud" : "Save Session"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={resetInterviewState}
                      className="min-h-[44px] px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>Retry Scenario</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Scorecard Assessment + Socratic Loop Escalation */}
            {hasSubmitted && scorecard && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 rounded-2xl shadow-sm space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
                  <div className="flex items-center gap-3.5">
                    <div className="w-14 h-14 rounded-2xl bg-slate-900 dark:bg-slate-950 border border-slate-800 flex items-center justify-center font-mono font-black tabular-nums text-amber-400 text-xl">
                      {scorecard.matchPercent}%
                    </div>
                    <div>
                      <span className="text-[11px] font-mono uppercase font-bold text-slate-400 tracking-wider block">
                        Boardroom Scorecard
                      </span>
                      <h4 className="font-extrabold text-slate-900 dark:text-white text-base sm:text-lg">
                        Grade: {scorecard.grade}
                      </h4>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      playLesson({
                        id: `hone-feedback-${selectedScenario.id}`,
                        title: `Feedback: ${selectedScenario.title}`,
                        module: "HONE Interview Feedback",
                        text: scorecard.interviewerFeedback,
                      })
                    }
                    className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4 text-amber-500" />
                    <span>Hear Feedback</span>
                  </button>
                </div>

                {evalNotice && (
                  <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200 font-medium">
                      <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                      <span>{evalNotice}</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleEvaluateResponse}
                      disabled={isEvaluating}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 shrink-0 self-end sm:self-auto cursor-pointer disabled:opacity-50"
                    >
                      {isEvaluating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                      <span>Retry Live AI</span>
                    </button>
                  </div>
                )}

                {mintedFeedback && (
                  <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                    {mintedFeedback}
                  </div>
                )}

                {/* 4 Rubric Bars */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: "Architecture", val: scorecard.rubricScores.accuracy, color: "bg-sky-500" },
                    { label: "Clarity", val: scorecard.rubricScores.communication, color: "bg-amber-500" },
                    { label: "Best Practices", val: scorecard.rubricScores.bestPractices, color: "bg-emerald-500" },
                    { label: "Business Value", val: scorecard.rubricScores.businessValue, color: "bg-indigo-500" },
                  ].map((m) => (
                    <div
                      key={m.label}
                      className="bg-slate-50 dark:bg-slate-950/70 p-3 border border-slate-200 dark:border-slate-800 rounded-xl"
                    >
                      <span className="text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400 uppercase block mb-1">
                        {m.label}
                      </span>
                      <span className="text-base font-black font-mono tabular-nums text-slate-900 dark:text-white">
                        {m.val}/100
                      </span>
                      <div className="w-full bg-slate-200 dark:bg-slate-800 h-1.5 mt-2 rounded-full overflow-hidden">
                        <div className={`${m.color} h-full rounded-full`} style={{ width: `${m.val}%` }} />
                      </div>
                    </div>
                  ))}
                </div>

                {/* Keyword Audit + Feedback */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="space-y-3">
                    <h5 className="font-extrabold text-xs text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                      <UserCheck className="w-4 h-4 text-emerald-500" />
                      Keyword Audit & Study Loop Actions
                    </h5>

                    <div className="space-y-2.5">
                      <div>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 block mb-1 font-bold">
                          Detected Terms:
                        </span>
                        {scorecard.foundKeywords.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {scorecard.foundKeywords.map((kw) => (
                              <span
                                key={kw}
                                className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 font-mono text-[11px] font-bold px-2 py-0.5 rounded-md"
                              >
                                {kw}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400 italic">None detected.</span>
                        )}
                      </div>

                      <div>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 block mb-1 font-bold">
                          Missed Architecture Keywords:
                        </span>
                        {scorecard.missingKeywords.length > 0 ? (
                          <div className="space-y-2">
                            <div className="flex flex-wrap gap-1.5">
                              {scorecard.missingKeywords.map((kw) => (
                                <span
                                  key={kw}
                                  className="bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-mono text-[11px] px-2 py-0.5 rounded-md"
                                >
                                  {kw}
                                </span>
                              ))}
                            </div>
                            <button
                              type="button"
                              onClick={() => handleMintMissingKeywords(scorecard.missingKeywords)}
                              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                            >
                              <PlusCircle className="w-3.5 h-3.5" />
                              <span>Mint Missed Terms to FSRS Deck</span>
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-emerald-600 dark:text-emerald-400 font-bold">
                            Full keyword coverage!
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3 bg-slate-50 dark:bg-slate-950/70 p-4 border border-slate-200 dark:border-slate-800 rounded-xl">
                    <h5 className="font-extrabold text-xs text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-amber-500" />
                      Executive Critique
                    </h5>
                    <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                      "{scorecard.interviewerFeedback}"
                    </p>
                    {onLaunchProfessorDrill && (
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic("medium");
                          onLaunchProfessorDrill({
                            sourceTab: "interview",
                            domainId: selectedScenario.domainId,
                            topic: `${selectedScenario.title} Debrief`,
                            preferredMode: "socratic",
                            prompt: `I just finished the HONE interview scenario "${selectedScenario.title}" (${scorecard.matchPercent}% match). Missing keywords: ${scorecard.missingKeywords.join(", ") || "none"}. Run a targeted Socratic debrief drill on those gaps.`,
                          });
                        }}
                        className="min-h-[44px] w-full px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Bot className="w-4 h-4" />
                        <span>Drill Gaps with Professor Cloud</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Optimal Structure */}
                <div className="bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/70 p-4 rounded-xl space-y-1.5">
                  <h5 className="font-extrabold text-xs text-amber-900 dark:text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 text-amber-500" />
                    Optimal Solution Framework
                  </h5>
                  <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                    {selectedScenario.optimalResponseStructure}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Right Sidebar: Interviewer & Scenario Selectors (4 cols) */}
          <div className="lg:col-span-4 space-y-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 rounded-2xl shadow-xs space-y-3">
              <h3 className="font-mono font-bold text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Interviewer Persona
              </h3>
              <div className="space-y-2">
                {INTERVIEWERS.map((interviewer) => {
                  const isSelected = selectedInterviewer.id === interviewer.id;
                  return (
                    <button
                      key={interviewer.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic("light");
                        setSelectedInterviewer(interviewer);
                        resetInterviewState();
                      }}
                      className={`w-full min-h-[60px] p-3 rounded-xl border text-left flex items-start gap-3 transition-all cursor-pointer ${
                        isSelected
                          ? "border-amber-500 bg-amber-50/60 dark:bg-amber-950/20"
                          : "border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/40 hover:border-slate-300 dark:hover:border-slate-700"
                      }`}
                    >
                      <span className="text-2xl shrink-0">{interviewer.emoji}</span>
                      <div className="min-w-0">
                        <h4 className="font-bold text-slate-900 dark:text-white text-xs truncate">
                          {interviewer.name}
                        </h4>
                        <p className="text-[11px] text-amber-700 dark:text-amber-400 font-semibold leading-tight">
                          {interviewer.role}
                        </p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                          {interviewer.focusArea}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 rounded-2xl shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-mono font-bold text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Boardroom Scenarios
                </h3>
                <span className="text-[11px] font-mono font-bold text-amber-600 dark:text-amber-400">
                  {SCENARIOS.length} Prompts
                </span>
              </div>

              <div className="space-y-2">
                {SCENARIOS.map((scenario) => {
                  const isSelected = selectedScenario.id === scenario.id;
                  return (
                    <button
                      key={scenario.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic("light");
                        setSelectedScenario(scenario);
                        resetInterviewState();
                      }}
                      className={`w-full p-3.5 rounded-xl border text-left space-y-1 transition-all cursor-pointer ${
                        isSelected
                          ? "border-amber-500 bg-amber-50/60 dark:bg-amber-950/20"
                          : "border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/40 hover:border-slate-300 dark:hover:border-slate-700"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase">
                        <span className="font-bold text-slate-500 dark:text-slate-400">{scenario.domain}</span>
                        <span className="font-bold text-amber-600 dark:text-amber-400">{scenario.difficulty}</span>
                      </div>
                      <h4 className="font-extrabold text-slate-900 dark:text-white text-xs sm:text-sm leading-tight">
                        {scenario.title}
                      </h4>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-snug">
                        {scenario.question}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Certification Master Checklist Roadmap */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-5">
            <div className="bg-slate-900 text-white p-6 rounded-2xl border border-slate-800 shadow-sm flex flex-col md:flex-row items-center justify-between gap-6">
              <div className="space-y-1.5 text-center md:text-left">
                <span className="text-[11px] font-mono uppercase font-bold text-amber-400 tracking-wider block">
                  Study Certification Tracker
                </span>
                <h3 className="font-extrabold text-lg tracking-tight">AWS CLF-C02 Master Checklist</h3>
                <p className="text-xs text-slate-300 max-w-md leading-relaxed">
                  Check off core phases as you progress through concepts, storage, IAM, and practice drills.
                </p>
              </div>

              <div className="flex items-center gap-4 shrink-0">
                <div className="relative w-20 h-20 flex items-center justify-center">
                  <svg className="w-full h-full transform -rotate-90">
                    <circle cx="40" cy="40" r="34" className="stroke-slate-700 fill-none" strokeWidth="6" />
                    <circle
                      cx="40"
                      cy="40"
                      r="34"
                      className="stroke-amber-400 fill-none transition-all duration-500"
                      strokeWidth="6"
                      strokeDasharray="213.6"
                      strokeDashoffset={String(213.6 - (213.6 * roadmapPercent) / 100)}
                    />
                  </svg>
                  <span className="absolute font-mono font-black tabular-nums text-sm text-white">
                    {roadmapPercent}%
                  </span>
                </div>
                <div>
                  <span className="text-[11px] font-bold text-slate-400 block uppercase">Completed</span>
                  <span className="text-xl font-black font-mono tabular-nums text-amber-400">
                    {completedRoadmapCount}/{totalRoadmapCount}
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              {roadmapItems.map((item: any, idx: number) => (
                <div
                  key={item.id}
                  className={`bg-white dark:bg-slate-900 border p-5 rounded-2xl shadow-xs transition-all flex items-start gap-4 ${
                    item.completed
                      ? "border-emerald-300 dark:border-emerald-800/70 bg-emerald-50/20 dark:bg-emerald-950/10"
                      : "border-slate-200 dark:border-slate-800"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleRoadmapItem(item.id)}
                    aria-label={`Toggle ${item.title}`}
                    className={`w-7 h-7 rounded-lg border shrink-0 mt-0.5 flex items-center justify-center transition-all cursor-pointer ${
                      item.completed
                        ? "bg-emerald-600 border-emerald-600 text-white"
                        : "border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-transparent"
                    }`}
                  >
                    <Check className="w-4 h-4 stroke-[3px]" />
                  </button>

                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                      <span className="font-bold text-amber-600 dark:text-amber-400 uppercase">{item.phase}</span>
                      <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {item.targetHours}
                      </span>
                    </div>

                    <h4
                      className={`text-sm font-extrabold ${
                        item.completed ? "line-through text-slate-400 dark:text-slate-500" : "text-slate-900 dark:text-white"
                      }`}
                    >
                      {idx + 1}. {item.title}
                    </h4>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{item.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-4 space-y-5">
            <div className="bg-slate-900 text-white p-5 rounded-2xl border border-slate-800 space-y-4">
              <h4 className="text-xs font-mono font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                <Award className="w-4 h-4" />
                High-Yield Distinctions
              </h4>
              <div className="space-y-3 text-xs text-slate-300 leading-relaxed">
                <div>
                  <span className="font-mono font-bold text-amber-300 block uppercase text-[11px]">
                    Security Groups vs Network ACLs
                  </span>
                  Security Groups are stateful at the instance level; Network ACLs are stateless at the subnet boundary.
                </div>
                <div>
                  <span className="font-mono font-bold text-amber-300 block uppercase text-[11px]">
                    Budgets vs Cost Explorer
                  </span>
                  Budgets trigger proactive threshold alerts; Cost Explorer visualizes historical spend and forecasts.
                </div>
                <div>
                  <span className="font-mono font-bold text-amber-300 block uppercase text-[11px]">
                    Developer vs Business Support
                  </span>
                  Developer provides business-hours email (&lt;12h/24h); Business gives 24/7 phone/chat (&lt;1h production SLA).
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
