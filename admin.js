let editingItemId = null;

document.addEventListener('DOMContentLoaded', async function() {
    await loadDashboard();
    await loadInventory();
    await loadSalesJournal();
    await loadExpenseJournal();
    await loadGeneralJournal();
    await loadAuditLogs();
    await loadBackupSales();

    document.getElementById('item-form').addEventListener('submit', saveItem);
    document.getElementById('item-image').addEventListener('change', function(e) {
        const file = e.target.files[0];
        if(file){
            const reader = new FileReader();
            reader.onload = () => {
                document.getElementById('image-preview').src = reader.result;
                document.getElementById('image-preview').style.display = 'block';
            };
            reader.readAsDataURL(file);
        } else {
            document.getElementById('image-preview').style.display = 'none';
        }
    });

    document.getElementById('sales-month').addEventListener('change', loadSalesJournal);
});

window.logout = () => {
    window.location.href = 'login.html';
};

window.showItemModal = showItemModal;

function showItemModal(item=null){
    const modal = new bootstrap.Modal(document.getElementById('itemModal'));
    const form = document.getElementById('item-form');
    form.reset();

    if(item){
        editingItemId = item.id;
        document.getElementById('itemModalLabel').textContent = 'Edit Item';
        document.getElementById('item-name').value = item.name;
        document.getElementById('item-price').value = item.price;
        document.getElementById('item-stock').value = item.stock;
        document.getElementById('item-category').value = item.category;
        if(item.image){
            document.getElementById('image-preview').src = item.image;
            document.getElementById('image-preview').style.display = 'block';
        } else {
            document.getElementById('image-preview').style.display = 'none';
        }
    } else {
        editingItemId = null;
        document.getElementById('itemModalLabel').textContent = 'Add Item';
        document.getElementById('image-preview').style.display = 'none';
    }
    modal.show();
}

async function saveItem(e){
    e.preventDefault();
    const name = document.getElementById('item-name').value;
    const price = parseFloat(document.getElementById('item-price').value);
    const stock = parseInt(document.getElementById('item-stock').value);
    const category = document.getElementById('item-category').value;

    const imageFile = document.getElementById('item-image').files[0];
    let image = '';
    if(imageFile){
        image = await new Promise(resolve => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.readAsDataURL(imageFile);
        });
    }

    if(editingItemId){
        const inventory = await getAllInventory();
        const item = inventory.find(i => i.id === editingItemId);
        item.name = name; item.price = price; item.stock = stock; item.category = category;
        if(image) item.image = image;
        await putInventoryItem(item);
        await addAuditLog({ date: new Date().toISOString(), action: `Admin edited item: ${name}` });
    } else {
        await addInventoryItem({ name, price, stock, category, image });
        await addAuditLog({ date: new Date().toISOString(), action: `Admin added item: ${name}` });
    }

    bootstrap.Modal.getInstance(document.getElementById('itemModal')).hide();
    await loadInventory();
    await loadDashboard();
}

async function editItem(id){
    const inventory = await getAllInventory();
    const item = inventory.find(i => i.id===id);
    if(item) showItemModal(item);
}

async function deleteItem(id){
    if(confirm('Are you sure you want to delete this item?')){
        await deleteInventoryItem(id);
        await addAuditLog({ date: new Date().toISOString(), action: `Admin deleted item with ID: ${id}` });
        await loadInventory();
        await loadDashboard();
    }
}

// --- Load Functions ---
async function loadInventory(){
    const inventory = await getAllInventory();
    const tbody = document.querySelector('#inventory-table tbody');
    tbody.innerHTML = '';
    inventory.forEach(item=>{
        const row = `<tr>
            <td><img src="${item.image||''}" width="50" height="50" style="object-fit: cover;"></td>
            <td>${item.name}</td>
            <td>${item.price}</td>
            <td>${item.stock}</td>
            <td>${item.category}</td>
            <td>
                <button class="btn btn-sm btn-primary me-1" onclick="editItem(${item.id})">Edit</button>
                <button class="btn btn-sm btn-danger" onclick="deleteItem(${item.id})">Delete</button>
            </td>
        </tr>`;
        tbody.insertAdjacentHTML('beforeend', row);
    });
}

async function loadDashboard(){
    const inventory = await getAllInventory();
    const sales = await getAllSales();
    const journals = await getAllJournals();
    const expenses = journals.filter(j=>j.type==='expense');

    document.getElementById('total-items').textContent = inventory.length;
    const totalGross = sales.reduce((sum,s)=>sum+s.total,0);
    const totalExpense = expenses.reduce((sum,e)=>sum+e.cash+e.gcash,0);
    document.getElementById('total-gross').textContent = totalGross.toFixed(2);
    document.getElementById('total-net').textContent = (totalGross-totalExpense).toFixed(2);
}

async function loadSalesJournal(){
    const month = document.getElementById('sales-month').value;
    const sales = await getAllSales();
    const tbody = document.querySelector('#sales-journal-table tbody');
    tbody.innerHTML = '';
    const currentYear = new Date().getFullYear();
    const monthlySales = {};
    sales.forEach(s=>{
        const date = s.date.split('T')[0];
        if(date.startsWith(`${currentYear}-${month}`)){
            if(!monthlySales[date]) monthlySales[date] = { table:0, food:0, drinks:0, gross:0 };
            s.items.forEach(i=>{
                monthlySales[date].gross += i.price*i.qty;
                if(i.category==='table') monthlySales[date].table+=i.price*i.qty;
                else if(i.category==='food') monthlySales[date].food+=i.price*i.qty;
                else if(i.category==='drinks') monthlySales[date].drinks+=i.price*i.qty;
            });
        }
    });
    Object.keys(monthlySales).forEach(date=>{
        const row = `<tr>
            <td>${date}</td>
            <td>${monthlySales[date].table.toFixed(2)}</td>
            <td>${(monthlySales[date].food+monthlySales[date].drinks).toFixed(2)}</td>
            <td>${monthlySales[date].gross.toFixed(2)}</td>
        </tr>`;
        tbody.insertAdjacentHTML('beforeend', row);
    });
    const totalMonthly = Object.values(monthlySales).reduce((sum,d)=>sum+d.gross,0);
    document.getElementById('monthly-gross').textContent = totalMonthly.toFixed(2);
}

async function loadExpenseJournal(){
    const journals = await getAllJournals();
    const expenses = journals.filter(j=>j.type==='expense');
    const tbody = document.querySelector('#expense-journal-table tbody');
    tbody.innerHTML = '';
    expenses.forEach(e=>{
        const row = `<tr>
            <td>${e.date}</td>
            <td>${e.description}</td>
            <td>${e.cash}</td>
            <td>${e.gcash}</td>
        </tr>`;
        tbody.insertAdjacentHTML('beforeend', row);
    });
    const totalExpenses = expenses.reduce((sum,e)=>sum+e.cash+e.gcash,0);
    document.getElementById('monthly-expenses').textContent = totalExpenses.toFixed(2);
}

async function loadGeneralJournal(){
    const sales = await getAllSales();
    const journals = await getAllJournals();
    const expenses = journals.filter(j=>j.type==='expense');
    const currentYear = new Date().getFullYear();
    const yearly = {};
    sales.forEach(s=>{
        const dateParts = s.date.split('-');
        if(dateParts[0]==currentYear){
            const month = dateParts[1];
            if(!yearly[month]) yearly[month]={gross:0, expenses:0};
            yearly[month].gross += s.total;
        }
    });
    expenses.forEach(e=>{
        const dateParts = e.date.split('-');
        if(dateParts[0]==currentYear){
            const month = dateParts[1];
            if(yearly[month]) yearly[month].expenses+=e.cash+e.gcash;
        }
    });
    const tbody = document.querySelector('#general-journal-table tbody');
    tbody.innerHTML='';
    Object.keys(yearly).forEach(month=>{
        const net = yearly[month].gross-yearly[month].expenses;
        const row = `<tr>
            <td>${month}</td>
            <td>${yearly[month].gross.toFixed(2)}</td>
            <td>${yearly[month].expenses.toFixed(2)}</td>
            <td>${net.toFixed(2)}</td>
        </tr>`;
        tbody.insertAdjacentHTML('beforeend', row);
    });
    const annualNet = Object.values(yearly).reduce((sum,m)=>sum+(m.gross-m.expenses),0);
    document.getElementById('annual-net').textContent = annualNet.toFixed(2);
}

async function loadAuditLogs(){
    const logs = await getAllAuditLogs();
    const tbody = document.querySelector('#audit-logs-table tbody');
    tbody.innerHTML='';
    logs.forEach(log=>{
        const row = `<tr>
            <td>${log.date}</td>
            <td>${log.action}</td>
        </tr>`;
        tbody.insertAdjacentHTML('beforeend', row);
    });
}

async function loadBackupSales(){
    const sales = await getAllSales();
    const tbody = document.querySelector('#backup-sales-table tbody');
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
