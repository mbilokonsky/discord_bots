import chalk from 'chalk';
import Spinnies from 'spinnies';
import { CostEstimator } from './cost-estimator';

export interface TokenUsage {
    input: number;
    output: number;
    cost?: number;
}

export class BotLogger {
    private botColorName: 'green' | 'magenta' | 'blue' | 'cyan';
    private spinnies: Spinnies;
    private operationStartTimes: Map<string, number>;
    private subStepStartTimes: Map<string, Map<string, number>>;
    private operationIntervals: Map<string, NodeJS.Timeout>;
    private operationMessages: Map<string, string>;

    constructor(botColorName: 'green' | 'magenta' | 'blue' | 'cyan' = 'green') {
        this.botColorName = botColorName;
        this.spinnies = new Spinnies({
            spinner: {
                interval: 80,
                frames: ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏']
            },
            succeedColor: 'green',
            failColor: 'red'
        });
        this.operationStartTimes = new Map();
        this.subStepStartTimes = new Map();
        this.operationIntervals = new Map();
        this.operationMessages = new Map();
    }

    private getColor() {
        return chalk[this.botColorName];
    }

    private formatDuration(ms: number): string {
        if (ms < 1000) {
            return `${ms.toFixed(0)}ms`;
        }
        return `${(ms / 1000).toFixed(1)}s`;
    }

    private getElapsedTime(operationId: string): string {
        const startTime = this.operationStartTimes.get(operationId);
        if (!startTime) return '';
        const elapsed = Date.now() - startTime;
        return chalk.dim(`[${this.formatDuration(elapsed)}]`);
    }

    private startElapsedTimeUpdater(operationId: string): void {
        // Update every 100ms
        const interval = setInterval(() => {
            const message = this.operationMessages.get(operationId);
            if (message) {
                this.spinnies.update(operationId, { text: `${message} ${this.getElapsedTime(operationId)}` });
            }
        }, 100);
        this.operationIntervals.set(operationId, interval);
    }

    private stopElapsedTimeUpdater(operationId: string): void {
        const interval = this.operationIntervals.get(operationId);
        if (interval) {
            clearInterval(interval);
            this.operationIntervals.delete(operationId);
        }
    }

    info(msg: string): void {
        console.log(chalk.blue('ℹ'), chalk.white(msg));
    }

    success(msg: string): void {
        console.log(chalk.green('✓'), chalk.white(msg));
    }

    error(msg: string): void {
        console.log(chalk.red('✗'), chalk.white(msg));
    }

    startOperation(operationId: string, message: string): void {
        this.operationStartTimes.set(operationId, Date.now());
        this.subStepStartTimes.set(operationId, new Map());
        this.operationMessages.set(operationId, message);
        this.spinnies.add(operationId, { text: `${message} ${this.getElapsedTime(operationId)}` });
        this.startElapsedTimeUpdater(operationId);
    }

    updateOperation(operationId: string, message: string): void {
        this.operationMessages.set(operationId, message);
        this.spinnies.update(operationId, { text: `${message} ${this.getElapsedTime(operationId)}` });
    }

    startSubStep(operationId: string, stepName: string): void {
        const subSteps = this.subStepStartTimes.get(operationId);
        if (subSteps) {
            subSteps.set(stepName, Date.now());
        }
    }

    completeSubStep(operationId: string, stepName: string, message: string): void {
        const subSteps = this.subStepStartTimes.get(operationId);
        const startTime = subSteps?.get(stepName);
        if (startTime) {
            const duration = Date.now() - startTime;
            const fullMessage = `${message} ${chalk.green(`[completed, ${this.formatDuration(duration)}]`)}`;
            this.operationMessages.set(operationId, fullMessage);
            this.spinnies.update(operationId, {
                text: `${fullMessage} ${this.getElapsedTime(operationId)}`
            });
            subSteps?.delete(stepName);
        } else {
            this.updateOperation(operationId, message);
        }
    }

    completeOperation(operationId: string, finalMessage: string): void {
        this.stopElapsedTimeUpdater(operationId);
        const elapsed = this.getElapsedTime(operationId);
        this.spinnies.succeed(operationId, { text: `${finalMessage} ${elapsed}` });
        this.operationStartTimes.delete(operationId);
        this.subStepStartTimes.delete(operationId);
        this.operationMessages.delete(operationId);
    }

    failOperation(operationId: string, errorMessage: string): void {
        this.stopElapsedTimeUpdater(operationId);
        const elapsed = this.getElapsedTime(operationId);
        this.spinnies.fail(operationId, { text: `${errorMessage} ${elapsed}` });
        this.operationStartTimes.delete(operationId);
        this.subStepStartTimes.delete(operationId);
        this.operationMessages.delete(operationId);
    }

    decision(operationId: string, action: string, msg: string, reasoning: string, tokens?: TokenUsage, totalTokens?: { input: number; output: number; total: number; cost?: number }): void {
        this.stopElapsedTimeUpdater(operationId);
        const actionColor = action === 'reply' ? chalk.cyan : action === 'react' ? chalk.yellow : chalk.gray;
        const icon = action === 'reply' ? '💬' : action === 'react' ? '👍' : '👁️';

        let tokenInfo = '';
        if (tokens && totalTokens) {
            const total = tokens.input + tokens.output;
            const totalCostStr = totalTokens.cost !== undefined ? ` ${chalk.green(`(${CostEstimator.formatCost(totalTokens.cost)})`)}` : '';

            tokenInfo = `\n    ${chalk.dim('Tokens:')} ${chalk.magenta(tokens.input.toLocaleString())} in / ${chalk.magenta(tokens.output.toLocaleString())} out / ${chalk.bold.magenta(total.toLocaleString())} total ${chalk.dim(`(Session: ${totalTokens.total.toLocaleString()}${totalCostStr})`)}`;
        }

        const elapsed = this.getElapsedTime(operationId);
        const finalMessage = `${chalk.dim('─'.repeat(80))}\n  ${icon}  ${actionColor.bold(action.toUpperCase())} ${elapsed}\n    ${chalk.dim('Message:')} ${chalk.white(msg)}\n    ${chalk.dim('Reason:')} ${chalk.italic(reasoning)}${tokenInfo}\n${chalk.dim('─'.repeat(80))}`;
        this.spinnies.succeed(operationId, { text: finalMessage });
        this.operationStartTimes.delete(operationId);
        this.subStepStartTimes.delete(operationId);
        this.operationMessages.delete(operationId);
    }

    startup(botName: string, model: string, channelId?: string): void {
        const color = this.getColor();
        console.log('\n' + color.bold('═'.repeat(80)));
        this.success(`Logged in as ${chalk.bold(botName)}`);
        this.info(`Using model: ${chalk.bold(model)}`);
        if (channelId) {
            this.info(`Restricted to channel: ${chalk.bold(channelId)}`);
        }
        console.log(color.bold('═'.repeat(80)) + '\n');
    }
}

