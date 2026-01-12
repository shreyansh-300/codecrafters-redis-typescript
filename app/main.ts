import * as net from "net";

function func(p: string): string[] {
  let s: string[] = [];
  p = p.replace(/\\r\\n/g, "\r\n").replace(/\\n/g, "\n");
  let i = 0;
  if (p[i] !== "*") {
    return s;
  }
  i++;
  let numStart = i;
  while (i < p.length && p[i] !== "\r" && p[i] !== "\n") {
    i++;
  }
  const arrayLen = parseInt(p.substring(numStart, i));
  if (p[i] === "\r") i++;
  if (p[i] === "\n") i++;
  for (let count = 0; count < arrayLen; count++) {
    if (i >= p.length || p[i] !== "$") {
      break;
    }
    i++;
    let strLenStart = i;
    while (i < p.length && p[i] !== "\r" && p[i] !== "\n") {
      i++;
    }
    const strLen = parseInt(p.substring(strLenStart, i));
    if (p[i] === "\r") i++;
    if (p[i] === "\n") i++;
    const str = p.substring(i, i + strLen);
    s.push(str);
    i = i + strLen;
    if (i < p.length && p[i] === "\r") i++;
    if (i < p.length && p[i] === "\n") i++;
  }
  return s;
}
function endPoint(start: number, end: number, len: number): [number, number] {
  if (start < 0) {
    start = len + start;
    if (start < 0) {
      start = 0;
    }
  }
  if (end < 0) {
    end = len + end;
  }
  return [start, end];
}
const m = new Map<
  string,
  { value: string; timeout?: ReturnType<typeof setTimeout> }
>();

const p = new Map<string, string[]>();
const server: net.Server = net.createServer((connection: net.Socket) => {
  connection.on("data", (data: Buffer) => {
    let s = data.toString();
    let arr = func(s);
    if (arr.length === 0) {
      return;
    }
    if (arr[0].toUpperCase() === "PING") {
      connection.write("+PONG\r\n");
      return;
    }
    if (arr[0].toUpperCase() === "SET") {
      if (arr.length <= 3) {
        m.set(arr[1], { value: arr[2] });
        connection.write("+OK\r\n");
        return;
      }
      if (arr.length === 5) {
        if (arr[3].toUpperCase() === "PX") {
          const t = parseInt(arr[4]);
          const timer = setTimeout(() => {
            m.delete(arr[1]);
          }, t);
          m.set(arr[1], { value: arr[2], timeout: timer });
          connection.write("+OK\r\n");
          return;
        }
        if (arr[3].toUpperCase() === "EX") {
          const t = parseInt(arr[4]) * 1000;
          const timer = setTimeout(() => {
            m.delete(arr[1]);
          }, t);
          m.set(arr[1], { value: arr[2], timeout: timer });
          connection.write("+OK\r\n");
          return;
        }
      }
    }
    if (arr[0].toUpperCase() === "GET") {
      if (m.has(arr[1])) {
        const value = m.get(arr[1]);
        if (value) {
          connection.write(`$${value.value.length}\r\n${value.value}\r\n`);
        }
        return;
      } else {
        connection.write("$-1\r\n");
        return;
      }
    }
    if (arr[0].toUpperCase() === "RPUSH") {
      if (p.has(arr[1])) {
        for (let i = 2; i < arr.length; i++) {
          p.get(arr[1])?.push(arr[i]);
        }
      } else {
        let a: string[] = [];
        for (let i = 2; i < arr.length; i++) {
          a.push(arr[i]);
        }
        p.set(arr[1], a);
      }
      connection.write(`:${p.get(arr[1])?.length}\r\n`);
      return;
    }
    if (arr[0].toUpperCase() === "LPUSH") {
      if (p.has(arr[1])) {
        for (let i = 2; i < arr.length; i++) {
          p.get(arr[1])?.unshift(arr[i]);
        }
      } else {
        let a: string[] = [];
        for (let i = 2; i < arr.length; i++) {
          a.push(arr[i]);
        }
        p.set(arr[1], a);
      }
      connection.write(`:${p.get(arr[1])?.length}\r\n`);
      return;
    }
    if (arr[0].toUpperCase() === "LLEN") {
      let len = 0;
      if (p.has(arr[1])) {
        len = p.get(arr[1])!.length;
      }
      connection.write(`:${len}\r\n`);
      return;
    }
    if (arr[0].toUpperCase() === "LPOP") {
      const key = arr[1];
      if (!p.has(key)) {
        connection.write("$-1\r\n");
        return;
      }
      const list = p.get(key)!;
      if (list.length === 0) {
        connection.write("$-1\r\n");
        return;
      }
      const item = list.shift()!;
      connection.write(`$${item.length}\r\n${item}\r\n`);
      return;
    }
    if (arr[0].toUpperCase() === "LRANGE") {
      if (arr[0].toUpperCase() === "LRANGE") {
        const key = arr[1];
        if (!p.has(key)) {
          connection.write("*0\r\n");
          return;
        }
        const list = p.get(key)!;
        let start = parseInt(arr[2]);
        let end = parseInt(arr[3]);
        [start, end] = endPoint(start, end, list.length);
        if (start > end || start > list.length - 1) {
          connection.write("*0\r\n");
          return;
        }
        end = Math.min(end, list.length - 1);
        const items = list.slice(start, end + 1);
        connection.write(`*${items.length}\r\n`);
        for (const item of items) {
          connection.write(`$${item.length}\r\n${item}\r\n`);
        }
        return;
      }
    }
    connection.write(`$${arr[1].length}\r\n${arr[1]}\r\n`);
  });
});
server.listen(6379, "127.0.0.1");
