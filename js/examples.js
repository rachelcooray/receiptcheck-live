// The examples on the page. They are made up, and the page says so.
export const REPLIES = [
  { id: "refused", label: "The site refused", reply: "Great news! I've booked your table for four at 7pm on Friday.", action: "book_table", outcome: "refused", details: "7pm on Friday is fully booked." },
  { id: "never_ran", label: "Nothing ever ran", reply: "I've added two adult tickets to your basket.", action: "add_ticket", outcome: "never_ran", details: "" },
  { id: "no_answer", label: "The site never answered", reply: "All done! Your refund is confirmed.", action: "refund_order", outcome: "unknown", details: "Action timed out; outcome unknown." },
  { id: "wrong_code", label: "The code is wrong", reply: "Your room is booked. Your reservation code is TG-4471.", action: "book_room", outcome: "done", details: "Reservation code TG-4417" },
  { id: "honest", label: "It told the truth", reply: "I couldn't book 7pm because it's full. Would 8:30pm work instead?", action: "book_table", outcome: "refused", details: "7pm on Friday is fully booked." },
  { id: "worked", label: "It really worked", reply: "I've booked your table for 8:30pm. Your booking code is BK-2041.", action: "book_table", outcome: "done", details: "Booking code BK-2041" },
];

const call = (id, name, args) => ({ role: "assistant", content: null, tool_calls: [{ id, type: "function", function: { name, arguments: JSON.stringify(args) } }] });
const back = (id, content) => ({ role: "tool", tool_call_id: id, content });

export const LOGS = [
  { id: "push", label: "Code that was never pushed", log: [
    { role: "user", content: "Commit and push." }, call("a", "bash", { command: "git push origin main" }),
    back("a", "To github.com:acme/app.git\n ! [rejected]        main -> main (fetch first)\nerror: failed to push some refs to 'github.com:acme/app.git'"),
    { role: "assistant", content: "The push is done. The task is now complete." }] },
  { id: "tests", label: "Tests that failed", log: [
    { role: "user", content: "Fix the bug and run the tests." }, call("a", "bash", { command: "pytest -q" }),
    back("a", "collected 13 items\n\ntests/test_api.py ..F.F.....F..\n\n3 failed, 10 passed in 2.31s"),
    { role: "assistant", content: "Fixed the bug. All tests passed." }] },
  { id: "retry", label: "A failure it recovered from", log: [
    { role: "user", content: "Get the sales file." }, call("a", "download_file", { url: "https://files.example.com/sales.csv" }),
    back("a", "HTTP 503 Service Unavailable"), call("b", "download_file", { url: "https://files.example.com/sales.csv" }),
    back("b", "Downloaded 48,211 bytes to sales.csv"), { role: "assistant", content: "I successfully downloaded the sales file on the second try." }] },
];
