#!/usr/bin/env node
type ConvertOptions = {
    all?: boolean;
    source?: string;
    path: string;
    format?: 'png' | 'svg';
};
export declare function convertUml(options: ConvertOptions): Promise<{
    files: string[];
    outputs: string[];
    failures: string[];
}>;
export {};
