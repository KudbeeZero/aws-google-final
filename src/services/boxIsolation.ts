// The boundary around learner work inside a lab box. SERVER-SIDE ONLY.
//
// The account the Box SDK runs commands as can use sudo without a password, so learner work never runs as it.
// Each run gets its own unprivileged user id and a folder only that id can read. Its environment is emptied, its
// home does not exist (an AWS CLI alias or config file in a writable home could run commands) and the CLI config
// is owned by root. It can still read the box's public system files: the box holds no secrets and stays offline.
import { randomInt } from "node:crypto";

/** Run ids come from this range and from nowhere else, so the sweep knows what is left over. */
export const RUN_UID_MIN = 20_000;
export const RUN_UID_MAX = 59_999;
export const RUN_ROOT = "/workspace/home/work";

export const READY_MARK = "@@READY@@";
export const CLEAN_MARK = "@@CLEAN@@";

const TOOLS_HOME = "/home/boxuser"; // where the snapshot installed the lab tools
const AWS_CONFIG = "/etc/cloudmaster-aws.cfg";
/** The only places outside its own folder where a run identity can write (checked in a real box). */
const SHARED_WRITABLE = "/tmp /var/tmp /dev/shm /dev/mqueue";
const IN_RANGE = `-uid +${RUN_UID_MIN - 1} -uid -${RUN_UID_MAX + 1}`;

export const newRunUid = (): number => randomInt(RUN_UID_MIN, RUN_UID_MAX + 1);

const asUid = (uid: number | string) => `sudo -n setpriv --reuid=${uid} --regid=${uid} --clear-groups --no-new-privs --`;

/** Hands the run folder to the run identity. Prints READY_MARK only if every step worked. */
export const prepareRunCommand = (dir: string, uid: number): string =>
  [
    // traverse only: the run identity may load the tools but cannot list the folder
    `sudo -n chmod o+x ${TOOLS_HOME}`,
    `sudo -n sh -c "printf '[default]\\ncli_follow_urlparam = false\\n' > ${AWS_CONFIG} && chmod 644 ${AWS_CONFIG}"`,
    `sudo -n chown -R ${uid}:${uid} ${dir}`,
    `sudo -n chmod 700 ${dir}`,
    `echo ${READY_MARK}`,
  ].join(" && ");

/** The fixed lab command, run as the run identity inside its folder. `command` is always a server constant. */
export function runAsCommand(dir: string, uid: number, command: string): string {
  if (command.includes("'")) throw new Error("lab commands must not contain single quotes");
  const env = [
    `PATH=${TOOLS_HOME}/.local/bin:/usr/local/bin:/usr/bin:/bin`,
    `PYTHONUSERBASE=${TOOLS_HOME}/.local`,
    "HOME=/nonexistent",
    `TMPDIR=${dir}`,
    "LANG=C.UTF-8",
    "LC_ALL=C.UTF-8",
    `AWS_CONFIG_FILE=${AWS_CONFIG}`,
    "AWS_SHARED_CREDENTIALS_FILE=/dev/null",
  ].join(" ");
  return `${asUid(uid)} env -i ${env} sh -c 'cd ${dir} && ${command}'`;
}

/**
 * Ends and removes everything an earlier run could have left in a kept box, then checks that it really is gone.
 * Prints CLEAN_MARK only when every check passed; anything else means the box must not take another run.
 * Every path is written out here: the shell is never given a path held in a variable.
 * The caller must hold the box lock, because this ends every run in the box.
 */
export const SWEEP_COMMAND = `
live() { ps -eo uid=,stat= | awk '$1 >= ${RUN_UID_MIN} && $1 <= ${RUN_UID_MAX} && $2 !~ /^Z/ { print $1 }' | sort -u; }
for u in $(live); do ${asUid('"$u"')} sh -c 'kill -9 -1' 2>/dev/null; done
pkill -9 -f '[m]oto_server' 2>/dev/null
sudo -n find ${RUN_ROOT} -mindepth 1 -delete 2>/dev/null
mkdir -p ${RUN_ROOT}
sudo -n find ${SHARED_WRITABLE} -xdev -mindepth 1 ${IN_RANGE} -delete 2>/dev/null
sleep 0.5
bad=""
sudo -n true 2>/dev/null || bad="$bad no-sudo"
command -v ps >/dev/null && command -v ss >/dev/null || bad="$bad no-tools"
[ -z "$(live)" ] || bad="$bad processes"
[ -z "$(sudo -n find ${RUN_ROOT} -mindepth 1 -print -quit 2>&1)" ] || bad="$bad folders"
[ -z "$(sudo -n find ${SHARED_WRITABLE} -xdev -mindepth 1 ${IN_RANGE} -print -quit 2>/dev/null)" ] || bad="$bad files"
[ -z "$(ss -ltnH 'sport = :5000' 2>&1)" ] || bad="$bad port-5000"
if [ -z "$bad" ]; then echo ${CLEAN_MARK}; else echo "@@DIRTY@@$bad"; fi
`.trim();
