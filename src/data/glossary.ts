/**
 * CLF-C02 service glossary. Each entry is written by hand. `what` never names the service, so it can be used as a
 * "which service is this?" question. Keep claims to what the AWS documentation says; leave out numbers that change.
 */
export const GLOSSARY_CATEGORIES = ["Compute", "Storage", "Database", "Networking", "Security", "Management", "Billing", "Integration"] as const;
export type GlossaryCategory = (typeof GLOSSARY_CATEGORIES)[number];

export interface GlossaryEntry {
  id: string;
  term: string;
  name: string;
  category: GlossaryCategory;
  what: string;
  trap: string;
  remember: string;
  compare: string[];
  /** A lab in this app that lets the learner work with it. */
  lab?: { tab: "s3" | "iam" | "cloudformation"; label: string };
}

const e = (id: string, term: string, name: string, category: GlossaryCategory, what: string, trap: string, remember: string, compare: string[], lab?: GlossaryEntry["lab"]): GlossaryEntry => ({ id, term, name, category, what, trap, remember, compare, lab });

const S3_LAB = { tab: "s3", label: "Practise in the S3 Lab" } as const;
const IAM_LAB = { tab: "iam", label: "Check a policy in the IAM Linter" } as const;
const TEMPLATE_LAB = { tab: "cloudformation", label: "Fix a template in Template Doctor" } as const;

export const GLOSSARY: GlossaryEntry[] = [
  e("ec2", "EC2", "Amazon Elastic Compute Cloud", "Compute", "Resizable virtual servers. You pick the size and operating system and manage what runs on it; AWS runs the physical hardware.", "You patch the guest operating system. If the question says no servers to manage, look at Lambda or Fargate instead.", "Choose it when you need control of the operating system or long-running software.", ["lambda", "fargate", "beanstalk"]),
  e("lambda", "Lambda", "AWS Lambda", "Compute", "Runs your code when an event happens, with no servers for you to manage. You pay for requests and run time.", "One run can last at most 15 minutes, so it is wrong for long continuous jobs.", "Short, event-driven work with nothing to patch.", ["ec2", "fargate"]),
  e("fargate", "Fargate", "AWS Fargate", "Compute", "Serverless compute for containers: you describe the task and never manage the servers underneath.", "It is not a container orchestrator by itself; it runs containers for ECS or EKS.", "Containers without managing instances.", ["ecs", "lambda", "ec2"]),
  e("ecs", "ECS", "Amazon Elastic Container Service", "Compute", "Starts, places and keeps Docker containers running as tasks and services.", "ECS is AWS's own orchestrator; EKS is the Kubernetes one.", "Run containers on instances you manage, or on Fargate.", ["fargate", "ec2"]),
  e("beanstalk", "Elastic Beanstalk", "AWS Elastic Beanstalk", "Compute", "Upload application code and it creates and manages the servers, load balancer and scaling for you.", "The resources are still real and billed; you can still reach and change them.", "A quick way to deploy a web app without designing the infrastructure.", ["cloudformation", "lambda", "ec2"]),
  e("autoscaling", "Auto Scaling", "Amazon EC2 Auto Scaling", "Compute", "Adds and removes instances to match demand, and replaces unhealthy ones.", "It changes the number of instances (horizontal scaling). It does not spread traffic; a load balancer does that.", "This is how elasticity looks for servers.", ["elb", "ec2"]),
  e("s3", "S3", "Amazon Simple Storage Service", "Storage", "Object storage in buckets, designed for very high durability. Good for files, backups, logs and static websites.", "It is not a disk: you cannot install an operating system or run a database engine directly on it.", "Objects reached over an API. Keep Block Public Access on unless you have a reason.", ["ebs", "efs", "glacier"], S3_LAB),
  e("ebs", "EBS", "Amazon Elastic Block Store", "Storage", "Block storage volumes that act as disks for virtual servers.", "A volume lives in one Availability Zone. Attaching one to several instances is a special case limited to certain volume types.", "A virtual hard drive. Snapshots can be restored in another zone.", ["efs", "s3"]),
  e("efs", "EFS", "Amazon Elastic File System", "Storage", "A shared file system that grows and shrinks by itself and can be mounted by many servers across Availability Zones.", "It speaks NFS and suits Linux. For Windows file shares, look at FSx.", "Many instances reading and writing the same files.", ["ebs", "s3"]),
  e("glacier", "S3 Glacier", "Amazon S3 Glacier storage classes", "Storage", "Very low-cost storage classes for archives that are rarely read.", "Cheaper classes can take minutes or hours to retrieve and have minimum storage periods.", "Long-term records and compliance archives.", ["s3", "ebs"], S3_LAB),
  e("rds", "RDS", "Amazon Relational Database Service", "Database", "Managed relational databases such as MySQL, PostgreSQL, MariaDB, Oracle and SQL Server, with backups and patching handled.", "You normally cannot log in to the underlying server. Multi-AZ is for availability; read replicas are for read traffic.", "SQL and transactions without running the database server yourself.", ["aurora", "dynamodb", "redshift"]),
  e("aurora", "Aurora", "Amazon Aurora", "Database", "A MySQL and PostgreSQL compatible relational database built by AWS that keeps copies of the data across three Availability Zones.", "It is relational, not NoSQL.", "Managed SQL where the question stresses performance and availability.", ["rds", "dynamodb"]),
  e("dynamodb", "DynamoDB", "Amazon DynamoDB", "Database", "A serverless key-value and document database with single-digit millisecond response at any scale.", "No SQL joins across tables. If the question needs complex relational queries, it is the wrong choice.", "Sessions, carts, gaming profiles: simple lookups at large scale.", ["rds", "elasticache"]),
  e("elasticache", "ElastiCache", "Amazon ElastiCache", "Database", "A managed in-memory cache (Valkey, Redis OSS or Memcached) with very fast responses.", "It speeds up reads in front of a database; it is not usually the system of record.", "Repeated reads slowing the database down.", ["dynamodb", "cloudfront"]),
  e("redshift", "Redshift", "Amazon Redshift", "Database", "A data warehouse for analytical queries over very large amounts of data.", "It is for analytics, not for a web application's day-to-day transactions.", "Reporting and business intelligence.", ["rds", "aurora"]),
  e("vpc", "VPC", "Amazon Virtual Private Cloud", "Networking", "Your own isolated network in AWS, with subnets, route tables and gateways that you control.", "Security groups are stateful and attach to resources; network ACLs are stateless and attach to subnets.", "The network spans a Region; each subnet sits in one Availability Zone.", ["directconnect", "route53"]),
  e("cloudfront", "CloudFront", "Amazon CloudFront", "Networking", "A content delivery network that caches content at edge locations close to users.", "It caches and delivers. Resolving DNS names is the job of Route 53.", "Lower latency for users far from your Region.", ["route53", "elasticache"]),
  e("route53", "Route 53", "Amazon Route 53", "Networking", "AWS's DNS service: registers domains, answers name lookups, checks health and routes by policy.", "It decides which address a name resolves to. It does not balance individual requests like a load balancer.", "Failover and latency-based routing between Regions.", ["cloudfront", "elb"]),
  e("elb", "ELB", "Elastic Load Balancing", "Networking", "Spreads incoming traffic across healthy targets in one or more Availability Zones.", "The Application Load Balancer reads HTTP (layer 7); the Network Load Balancer works with TCP and UDP (layer 4).", "Pair it with Auto Scaling for availability.", ["autoscaling", "route53"]),
  e("directconnect", "Direct Connect", "AWS Direct Connect", "Networking", "A dedicated physical network connection from your premises to AWS.", "It is private but not encrypted by default, and takes time to set up. A site-to-site VPN runs over the internet.", "Steady, predictable bandwidth for hybrid setups.", ["vpc", "cloudfront"]),
  e("iam", "IAM", "AWS Identity and Access Management", "Security", "Controls who can do what in your account through users, groups, roles and policies.", "Give applications on AWS a role, not long-lived access keys. An explicit deny beats any allow.", "Least privilege, and MFA on the root user.", ["organizations", "kms"], IAM_LAB),
  e("kms", "KMS", "AWS Key Management Service", "Security", "Creates and controls the encryption keys that many AWS services use to protect data.", "CloudHSM gives you dedicated hardware you control; this is the managed shared service.", "Encryption at rest with audited key use.", ["iam", "macie"]),
  e("waf", "WAF", "AWS WAF", "Security", "A web application firewall that filters HTTP requests, for example to block SQL injection or cross-site scripting.", "It works on web requests (layer 7). Network floods are the job of Shield.", "Rules on CloudFront, an Application Load Balancer or an API.", ["shield", "guardduty"]),
  e("shield", "Shield", "AWS Shield", "Security", "Protection against distributed denial of service (DDoS) attacks.", "Standard is automatic at no extra cost. Advanced is paid and adds more protection and expert help.", "Think DDoS.", ["waf", "guardduty"]),
  e("guardduty", "GuardDuty", "Amazon GuardDuty", "Security", "Watches account activity and network and DNS logs for signs of threats, such as stolen credentials or crypto mining.", "It detects and reports. It does not block traffic by itself or scan for missing patches.", "Threat detection you switch on, with no agents needed for the basic sources.", ["inspector", "macie", "waf"]),
  e("inspector", "Inspector", "Amazon Inspector", "Security", "Scans servers, container images and functions for software vulnerabilities and unintended network exposure.", "It finds weaknesses, not live attackers: that is GuardDuty.", "Is any installed package known to be vulnerable?", ["guardduty", "trustedadvisor"]),
  e("macie", "Macie", "Amazon Macie", "Security", "Finds and reports sensitive data, such as personal information, stored in buckets.", "It looks inside S3 data. It is not a general threat detector.", "Personal data discovery in S3.", ["guardduty", "s3"]),
  e("cloudwatch", "CloudWatch", "Amazon CloudWatch", "Management", "Collects metrics and logs, draws dashboards and raises alarms about how resources are performing.", "Performance and logs. Who made an API call is CloudTrail.", "Alarm when CPU or errors cross a line.", ["cloudtrail", "config"]),
  e("cloudtrail", "CloudTrail", "AWS CloudTrail", "Management", "Records the API calls made in your account: who did what, when and from where.", "Recent events can be viewed by default, but keeping them long term needs a trail.", "Who deleted that bucket?", ["cloudwatch", "config"]),
  e("config", "Config", "AWS Config", "Management", "Records how resources are configured over time and checks them against rules.", "It answers what a resource looked like and whether it complies, not who is attacking it.", "Configuration history and compliance.", ["cloudtrail", "trustedadvisor"]),
  e("cloudformation", "CloudFormation", "AWS CloudFormation", "Management", "Creates and updates resources from a template, so the same setup can be repeated reliably.", "You pay for the resources it creates. Changing them by hand makes them drift from the template.", "Infrastructure as code.", ["beanstalk", "config"], TEMPLATE_LAB),
  e("trustedadvisor", "Trusted Advisor", "AWS Trusted Advisor", "Management", "Checks your account against best practices such as cost savings, security, performance, resilience and service quotas, and recommends fixes.", "It recommends; you decide and act. The full set of checks needs a paid support plan.", "Idle resources and obvious security gaps.", ["inspector", "config", "costexplorer"]),
  e("costexplorer", "Cost Explorer", "AWS Cost Explorer", "Billing", "Charts what you have spent and used, filters it by service or tag, and forecasts what comes next.", "To be warned when spending crosses a limit, use Budgets.", "Where did the money go?", ["budgets", "calculator"]),
  e("budgets", "Budgets", "AWS Budgets", "Billing", "Set a cost or usage limit and get alerts when actual or forecast spending crosses it.", "By default it only alerts. Actions that restrict or stop things must be configured.", "Warn me before the bill surprises me.", ["costexplorer", "calculator"]),
  e("calculator", "Pricing Calculator", "AWS Pricing Calculator", "Billing", "Estimates the cost of a design before you build it.", "It estimates from what you type in; it does not read your real usage.", "Planning a new workload's cost.", ["costexplorer", "budgets"]),
  e("organizations", "Organizations", "AWS Organizations", "Billing", "Manages many accounts together, with one bill and policies that limit what member accounts may do.", "Service control policies set a ceiling; they grant no permissions by themselves.", "Consolidated billing across accounts.", ["iam", "budgets"]),
  e("sqs", "SQS", "Amazon Simple Queue Service", "Integration", "A message queue: producers add messages and consumers collect them when ready.", "Consumers pull from a queue. To push one message to many subscribers, use SNS.", "Decouple parts so a spike waits in line instead of failing.", ["sns"]),
  e("sns", "SNS", "Amazon Simple Notification Service", "Integration", "Publishes a message to a topic and pushes it to every subscriber, such as queues, functions, email or text.", "It pushes at once; it is not a place for work to wait. Pair it with SQS for that.", "One event, many receivers.", ["sqs"]),
];

export const entryById = (id: string) => GLOSSARY.find((g) => g.id === id);

/** Matches on the short name first, then the full name, then the description. */
export function searchGlossary(query: string, category: GlossaryCategory | "All"): GlossaryEntry[] {
  const q = query.trim().toLowerCase();
  const pool = GLOSSARY.filter((g) => category === "All" || g.category === category);
  if (!q) return pool;
  const rank = (g: GlossaryEntry) => (g.term.toLowerCase().startsWith(q) ? 0 : g.term.toLowerCase().includes(q) ? 1 : g.name.toLowerCase().includes(q) ? 2 : g.what.toLowerCase().includes(q) ? 3 : 4);
  return pool.map((g) => ({ g, r: rank(g) })).filter((x) => x.r < 4).sort((a, b) => a.r - b.r).map((x) => x.g);
}

/** Four names for one description: the answer, the services it gets confused with, then others from its category. */
export function choicesFor(answer: GlossaryEntry, random: () => number = Math.random): GlossaryEntry[] {
  const shuffle = <T,>(list: T[]) => list.map((v) => ({ v, k: random() })).sort((a, b) => a.k - b.k).map((x) => x.v);
  const confused = shuffle(answer.compare.map(entryById).filter(Boolean) as GlossaryEntry[]);
  const near = shuffle(GLOSSARY.filter((g) => g.category === answer.category));
  const rest = shuffle(GLOSSARY);
  const wrong = [...new Set([...confused, ...near, ...rest])].filter((g) => g.id !== answer.id).slice(0, 3);
  return shuffle([answer, ...wrong]);
}
