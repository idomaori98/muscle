// The database stores weights as `numeric`, which the driver returns as strings
// ("62.50"). The API speaks numbers, and this is the only place that converts.
export const weightToDb = (value: number) => value.toFixed(2);
export const weightFromDb = (value: string) => Number(value);
