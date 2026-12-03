// Scripts written into a lab Box next to the learner's input. Kept in the repo (not the snapshot)
// so grading logic can change without rebuilding the snapshot.

/**
 * IAM policy linter. parliament's CLI refuses to run when stdin is not a TTY, so call its Python API.
 * Prints one line: "@@RESULT@@" + JSON array of findings.
 */
export const IAM_LINT_RUNNER_PY = String.raw`
import json, warnings
warnings.filterwarnings("ignore")
from parliament import analyze_policy_string, enhance_finding

policy = analyze_policy_string(open("policy.json").read(), include_community_auditors=True)
out = []
for f in policy.findings:
    try:
        f = enhance_finding(f)
    except Exception:
        # community-auditor issues have no entry in parliament's built-in config
        f.title, f.severity, f.description = f.issue.replace("_", " ").capitalize(), "MEDIUM", ""
    out.append({"issue": f.issue, "title": getattr(f, "title", ""), "severity": getattr(f, "severity", ""),
                "description": getattr(f, "description", ""), "detail": f.detail, "location": f.location})
print("@@RESULT@@" + json.dumps(out, default=str))
`;

/**
 * S3 lab runner. Reads lab.json ({ commands, checks }), starts a local moto S3 server, runs each
 * command WITHOUT a shell (shlex + argv), then grades the bucket state with boto3.
 * Prints one line: "@@RESULT@@" + JSON { baseline, steps, checks }; baseline and each step list the passing check ids.
 */
export const S3_LAB_RUNNER_PY = String.raw`
import json, os, re, shlex, socket, subprocess, sys, time

# Learner commands can create files in this folder: Python must never import code from it.
sys.path = [p for p in sys.path if p not in ("", os.getcwd(), os.path.dirname(os.path.abspath(__file__)))]

ENDPOINT = "http://127.0.0.1:5000"
env = dict(os.environ, AWS_ACCESS_KEY_ID="testing", AWS_SECRET_ACCESS_KEY="testing",
           AWS_DEFAULT_REGION="us-east-1", AWS_PAGER="", AWS_EC2_METADATA_DISABLED="true")
lab = json.load(open("lab.json"))

srv = subprocess.Popen(["moto_server", "-p", "5000"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
for _ in range(150):
    try:
        socket.create_connection(("127.0.0.1", 5000), 0.2).close()
        break
    except OSError:
        time.sleep(0.1)

# --- path guard (same rules as src/lib/s3Guard.ts)
# Flags the lab controls, or that load arguments from somewhere the path rules cannot see. Abbreviations count.
BLOCKED_FLAGS = ("--endpoint-url", "--profile", "--debug", "--cli-input-json", "--cli-input-yaml")

def blocked_flag(arg):
    name = arg.split("=", 1)[0]
    return name.startswith("--") and len(name) > 2 and any(f.startswith(name) for f in BLOCKED_FLAGS)

def escapes(path):
    return path.startswith(("/", "~", "\\")) or ".." in re.split(r"[/\\]", path)

def outside_lab_folder(arg):
    # Local paths must stay inside this run's folder. No prefix is exempt: "s3://.." is an ordinary relative path
    # wherever the CLI expects a local file. file:// can sit inside shorthand, and the CLI expands ~ and $ in it.
    v = arg.split("=", 1)[1] if arg.startswith("--") and "=" in arg else arg
    if escapes(v):
        return True
    return any("$" in rest or escapes(re.split(r"[,\]}\s]", rest)[0]) for rest in re.split(r"fileb?://", v)[1:])
# --- end of path guard

# Incident labs: fixed server commands leave the account broken before the learner's first line. If any of them
# fails, print no result at all so the attempt is reported as a sandbox failure, never graded.
for argv in lab.get("setup", []):
    if subprocess.run(argv + ["--endpoint-url", ENDPOINT], capture_output=True, timeout=20, env=env).returncode != 0:
        srv.terminate()
        raise SystemExit(1)

import boto3
s3 = boto3.client("s3", endpoint_url=ENDPOINT, region_name="us-east-1",
                  aws_access_key_id="testing", aws_secret_access_key="testing")

def check(c):
    t, b = c["type"], c.get("bucket")
    try:
        if t == "bucket_exists":
            s3.head_bucket(Bucket=b)
            return True
        if t == "versioning":
            return s3.get_bucket_versioning(Bucket=b).get("Status") == "Enabled"
        if t == "object_exists":
            s3.head_object(Bucket=b, Key=c["key"])
            return True
        if t == "public_access_block":
            cfg = s3.get_public_access_block(Bucket=b)["PublicAccessBlockConfiguration"]
            return all(cfg.get(k) for k in ("BlockPublicAcls", "IgnorePublicAcls", "BlockPublicPolicy", "RestrictPublicBuckets"))
        if t == "no_public_policy":
            s3.head_bucket(Bucket=b)
            try:
                doc = json.loads(s3.get_bucket_policy(Bucket=b)["Policy"])
            except Exception as e:
                return getattr(e, "response", {}).get("Error", {}).get("Code") == "NoSuchBucketPolicy"
            statements = doc.get("Statement", [])
            for st in statements if isinstance(statements, list) else [statements]:
                who = st.get("Principal")
                if isinstance(who, dict):
                    who = [v for x in who.values() for v in (x if isinstance(x, list) else [x])]
                if st.get("Effect") == "Allow" and ("NotPrincipal" in st or who == "*" or (isinstance(who, list) and "*" in who)):
                    return False
            return True
        if t == "kms_encryption":
            rules = s3.get_bucket_encryption(Bucket=b)["ServerSideEncryptionConfiguration"]["Rules"]
            return any(r["ApplyServerSideEncryptionByDefault"]["SSEAlgorithm"] == "aws:kms" for r in rules)
        if t == "tag":
            tags = {x["Key"]: x["Value"] for x in s3.get_bucket_tagging(Bucket=b)["TagSet"]}
            return tags.get(c["key"]) == c["value"]
        if t == "lifecycle_expiration":
            rules = s3.get_bucket_lifecycle_configuration(Bucket=b)["Rules"]
            return any(r.get("Status") == "Enabled" and r.get("Expiration", {}).get("Days") == c["days"] for r in rules)
    except Exception:
        return False
    return False

def run_line(line):
    try:
        argv = shlex.split(line)
    except ValueError as e:
        return ({"command": line, "ok": False, "output": "Could not parse this line: %s" % e})
    if len(argv) < 3 or argv[0] != "aws" or argv[1] not in ("s3", "s3api"):
        return ({"command": line, "ok": False, "output": "Only 'aws s3 ...' and 'aws s3api ...' commands run in this lab."})
    if any(blocked_flag(a) for a in argv):
        return ({"command": line, "ok": False, "output": "That flag is managed by the lab."})
    if any(outside_lab_folder(a) for a in argv[2:]):
        return ({"command": line, "ok": False, "output": "Use file names in the lab folder only (no absolute paths, ~, $ or ..)."})
    try:
        p = subprocess.run(argv + ["--endpoint-url", ENDPOINT], capture_output=True, text=True, timeout=20, env=env)
        out = (p.stdout + p.stderr).strip()
        return ({"command": line, "ok": p.returncode == 0, "output": out[-1500:]})
    except subprocess.TimeoutExpired:
        return ({"command": line, "ok": False, "output": "Command timed out."})

# The ids of the checks that pass right now. Recorded for the replay only: the grade below reads the final state.
def passing():
    return [c["id"] for c in lab["checks"] if check(c)]

baseline = passing()
steps = []
for line in lab["commands"]:
    step = run_line(line)
    step["passing"] = passing()
    steps.append(step)

checks = [{"id": c["id"], "passed": check(c)} for c in lab["checks"]]
srv.terminate()
print("@@RESULT@@" + json.dumps({"baseline": baseline, "steps": steps, "checks": checks}))
`;

/**
 * Template Doctor checkup. Runs cfn-lint on template.txt and parses the same file with cfn-lint's own decoder, so
 * the server can apply its fixed rules to the structure (CloudFormation short tags included).
 * Prints one line: "@@RESULT@@" + JSON { lint, template } (template is null when it cannot be parsed or is huge).
 */
export const CFN_REVIEW_RUNNER_PY = String.raw`
import json, subprocess, warnings
warnings.filterwarnings("ignore")

p = subprocess.run(["cfn-lint", "--format", "json", "template.txt"], capture_output=True, text=True, timeout=25)
text = p.stdout.strip()
try:
    lint = json.loads(text[text.index("["):]) if text else []
except ValueError:
    raise SystemExit(1)

template = None
try:
    from cfnlint.decode import decode
    parsed, _ = decode("template.txt")
    if isinstance(parsed, dict):
        dumped = json.dumps(parsed, default=str)
        if len(dumped) <= 200000:
            template = json.loads(dumped)
except Exception:
    template = None

print("@@RESULT@@" + json.dumps({"lint": lint, "template": template}))
`;

/**
 * Practice deploy. Creates the learner's template as a stack in a local mock AWS (moto) and reports what the mock
 * created. Where it knows how, it asks the mock whether the resource really exists ("verified").
 * Prints one line: "@@RESULT@@" + JSON { status, reason, resources }.
 */
export const CFN_REHEARSAL_RUNNER_PY = String.raw`
import json, socket, subprocess, time, warnings
warnings.filterwarnings("ignore")

ENDPOINT = "http://127.0.0.1:5000"
srv = subprocess.Popen(["moto_server", "-p", "5000"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
for _ in range(150):
    try:
        socket.create_connection(("127.0.0.1", 5000), 0.2).close()
        break
    except OSError:
        time.sleep(0.1)

import boto3

def client(name):
    return boto3.client(name, endpoint_url=ENDPOINT, region_name="us-east-1",
                        aws_access_key_id="testing", aws_secret_access_key="testing")

PROBES = {
    "AWS::S3::Bucket": lambda i: client("s3").head_bucket(Bucket=i),
    "AWS::IAM::Role": lambda i: client("iam").get_role(RoleName=i),
    "AWS::Lambda::Function": lambda i: client("lambda").get_function(FunctionName=i),
    "AWS::DynamoDB::Table": lambda i: client("dynamodb").describe_table(TableName=i),
    "AWS::SQS::Queue": lambda i: client("sqs").get_queue_attributes(QueueUrl=i),
    "AWS::SNS::Topic": lambda i: client("sns").get_topic_attributes(TopicArn=i),
}

status, reason, resources = "FAILED", "", []
try:
    cfn = client("cloudformation")
    cfn.create_stack(StackName="practice", TemplateBody=open("template.txt").read(),
                     Capabilities=["CAPABILITY_IAM", "CAPABILITY_NAMED_IAM", "CAPABILITY_AUTO_EXPAND"])
    for _ in range(40):
        stack = cfn.describe_stacks(StackName="practice")["Stacks"][0]
        status, reason = stack["StackStatus"], stack.get("StackStatusReason", "")
        if not status.endswith("IN_PROGRESS"):
            break
        time.sleep(0.5)
    for r in cfn.list_stack_resources(StackName="practice")["StackResourceSummaries"][:30]:
        kind, physical = r["ResourceType"], str(r.get("PhysicalResourceId", ""))
        verified = None
        if kind in PROBES:
            try:
                PROBES[kind](physical)
                verified = True
            except Exception:
                verified = False
        resources.append({"logicalId": r["LogicalResourceId"], "type": kind, "physicalId": physical[:120], "verified": verified})
except Exception as e:
    status, reason = "FAILED", str(e)
srv.terminate()
print("@@RESULT@@" + json.dumps({"status": status, "reason": reason[:400], "resources": resources}))
`;
