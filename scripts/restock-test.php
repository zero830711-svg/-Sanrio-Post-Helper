undefined
assert(stockRows(['count'=>0])===[]);
assert(stockRows(['error'=>'error'])===null);
assert(stockRows(['Items'=>[['Item'=>$i]]])===[$i]);
assert(stockRows(['items'=>[$i]])===[$i]);
