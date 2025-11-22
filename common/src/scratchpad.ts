import * as fs from 'fs';
import * as path from 'path';

export interface ScratchpadEntry {
    key: string;
    value: string;
    addedBy: string;
    timestamp: number;
}

export class Scratchpad {
    private filePath: string;
    private data: Map<string, ScratchpadEntry>;

    constructor(botName: string, dataDir?: string) {
        // Store scratchpad in a data directory
        const dir = dataDir || path.join(process.cwd(), 'data');
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }

        this.filePath = path.join(dir, `${botName}_scratchpad.json`);
        this.data = new Map();
        this.load();
    }

    private load(): void {
        try {
            if (fs.existsSync(this.filePath)) {
                const content = fs.readFileSync(this.filePath, 'utf-8');
                const entries: ScratchpadEntry[] = JSON.parse(content);
                this.data = new Map(entries.map(e => [e.key, e]));
            }
        } catch (error) {
            console.error('Error loading scratchpad:', error);
        }
    }

    private save(): void {
        try {
            const entries = Array.from(this.data.values());
            fs.writeFileSync(this.filePath, JSON.stringify(entries, null, 2));
        } catch (error) {
            console.error('Error saving scratchpad:', error);
        }
    }

    set(key: string, value: string, addedBy: string): void {
        this.data.set(key, {
            key,
            value,
            addedBy,
            timestamp: Date.now()
        });
        this.save();
    }

    get(key: string): ScratchpadEntry | undefined {
        return this.data.get(key);
    }

    delete(key: string): boolean {
        const deleted = this.data.delete(key);
        if (deleted) {
            this.save();
        }
        return deleted;
    }

    getAll(): ScratchpadEntry[] {
        return Array.from(this.data.values());
    }

    clear(): void {
        this.data.clear();
        this.save();
    }

    toString(): string {
        const entries = this.getAll();
        if (entries.length === 0) {
            return 'Scratchpad is empty.';
        }

        return entries
            .map(e => `- ${e.key}: ${e.value} (added by ${e.addedBy})`)
            .join('\n');
    }
}
