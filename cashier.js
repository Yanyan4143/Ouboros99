let cart = [];

document.addEventListener('DOMContentLoaded', async function(){
    await loadInventory();
    loadCart();
    await loadSalesHistory();

    document.getElementById('expense-form').addEventListener('submit', addExpense);
    document.getElementById('checkout-btn').addEventListener('click', checkout);
    document.getElementById('void-btn').addEventListener('click', voidSelected);
});

window.logout = ()=>{
    window.location.href='login.html';
};

// --- Inventory ---
async function loadInventory(){
    const inventory = await getAllInventory();
    const tbody = document.querySelector('#inventory-table tbody');
    tbody.innerHTML='';
    inventory.forEach(item=>{
        const row = `<tr>
            <td><img src="${item.image||''}" width="50" height="50" style="object-fit: cover;"></td>
            <td>${item.name}</td>
            <td>${item.price}</td>
            <td>${item.stock}</td>
            <td>${item.category}</td>
            <td><button class="btn btn-primary btn-sm" onclick="addToCart(${item.id},'${item.name}',${item.price},'${item.category}')">Add to Cart</button></td>
        </tr>`;
        tbody.insertAdjacentHTML('beforeend', row);
    });
}

// --- Cart ---
function addToCart(id,name,price,category){
    const existing = cart.find(c=>c.id===id);
    if(existing) existing.qty++;
    else cart.push({id,name,price,category,qty:1});
    loadCart();
}

function loadCart(){
    const tbody = document.querySelector('#cart-table tbody');
    tbody.innerHTML='';
    cart.forEach((c,i)=>{
        const row = `<tr>
            <td>${c.name}</td>
            <td>${c.price}</td>
            <td>${c.qty}</td>
            <td>${(c.price*c.qty).toFixed(2)}</td>
            <td><button class="btn btn-sm btn-danger" onclick="removeFromCart(${i})">Remove</button></td>
        </tr>`;
        tbody.insertAdjacentHTML('beforeend', row);
    });
    const total = cart.reduce((sum,c)=>sum+c.price*c.qty,0);
    document.getElementById('cart-total').textContent = total.toFixed(2);
}

function removeFromCart(index){
    cart.splice(index,1);
    loadCart();
}

function voidSelected(){
    if(confirm('Void current cart?')){
        cart=[];
        loadCart();
    }
}

// --- Checkout ---
async function checkout(){
    if(cart.length===0) return alert('Cart is empty');
    const date = new Date().toISOString();
    const total = cart.reduce((sum,c)=>sum+c.price*c.qty,0);
    await addSale({ date, items:cart, total });
    for(const item of cart){
        const inventory = await getAllInventory();
        const invItem = inventory.find(i=>i.id===item.id);
        if(invItem) await updateInventoryStock(item.id, invItem.stock-item.qty);
    }
    await addAuditLog({ date, action:'Cashier checked out items'});
    cart=[];
    loadCart();
    await loadInventory();
    await loadSalesHistory();
}

// --- Sales History ---
async function loadSalesHistory(){
    const sales = await getAllSales();
    const tbody = document.querySelector('#sales-history tbody');
    tbody.innerHTML='';
    sales.forEach(s=>{
        s.items.forEach(i=>{
            const row = `<tr>
                <td>${i.name}</td>
                <td>${i.price}</td>
                <td>${i.qty}</td>
                <td>${i.category}</td>
                <td>${s.date}</td>
            </tr>`;
            tbody.insertAdjacentHTML('beforeend', row);
        });
    });
}

// --- Expenses ---
async function addExpense(e){
    e.preventDefault();
    const description = document.getElementById('expense-desc').value;
    const cash = parseFloat(document.getElementById('expense-cash').value) || 0;
    const gcash = parseFloat(document.getElementById('expense-gcash').value) || 0;
    const date = new Date().toISOString();
    await addJournalEntry({ type:'expense', date, description, cash, gcash });
    await addAuditLog({ date, action:`Cashier added expense: ${description}` });
    e.target.reset();
}
