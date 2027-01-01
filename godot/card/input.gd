extends RefCounted
## 输入表的行顺序即优先级。每个条件用带符号的序号表示，负号为否定。
## 遇到缺失条件只在该谓词真正求值时报告，与网页参考解释器一致。
var programs := {}

func register(id: int, code: PackedFloat64Array):
    var rows := []
    var terms := PackedInt32Array()
    for term in code:
        if term == 0:
            rows.append(terms)
            terms = PackedInt32Array()
        else:
            terms.append(int(term))
    programs[id] = rows

func choose(id: int, present: int, truth: int) -> int:
    var rows: Array = programs[id]
    for i in rows.size():
        var matches := true
        for term in rows[i]:
            var mask := 1 << (absi(term)-1)
            if (present & mask) == 0:
                return -absi(term)
            if ((truth & mask)!=0) != (term>0):
                matches = false
                break
        if matches:
            return i
    return rows.size()

# Named tables come from the build's interaction graph. Compile each priority
# list once and keep the existing short-circuit semantics of choose().
var tables={}

func bind_table(name,rows):
    var fields=[]
    var results=[]
    var code=PackedFloat64Array()
    for row in rows:
        for term in row[0].split(" ",false):
            if term=="*":continue
            var field=term.trim_prefix("!")
            if field not in fields:fields.append(field)
            code.append((fields.find(field)+1)*(-1 if term.begins_with("!") else 1))
        code.append(0)
        results.append(row[1])
    var id=-(tables.size()+1)
    register(id,code)
    tables[name]={"id":id,"fields":fields,"results":results}

func decide(name,facts):
    var table=tables[name]
    var present=0
    var truth=0
    for i in table.fields.size():
        var field=table.fields[i]
        if not facts.has(field):continue
        present|=1<<i
        if facts[field]:truth|=1<<i
    var result=choose(table.id,present,truth)
    if result<0 or result>=table.results.size():
        push_error("Missing interaction rule for "+str(name))
        return ""
    return table.results[result]
