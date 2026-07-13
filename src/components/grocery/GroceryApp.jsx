import React, { useState, useEffect, useMemo } from 'react';
import { 
  ArrowLeft, 
  Search, 
  Bell, 
  ShoppingCart, 
  Trash2, 
  Edit3, 
  FilePlus,
  Home as HomeIcon, 
  ClipboardList, 
  Grid, 
  MoreHorizontal, 
  Plus, 
  Minus,
  UtensilsCrossed,
  User,
  Calendar,
  ChevronDown,
  Sun,
  Moon,
  Download,
  Flame,
  CreditCard,
  Check,
  X,
  RefreshCw
} from 'lucide-react';
import { 
  ResponsiveContainer, 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip 
} from 'recharts';
import * as XLSX from 'xlsx';
const groceryCategories = [
  {
    id: 'favourites',
    name: 'Favourites',
    emoji: '🔥',
    color: '#FF9F43',
    itemCount: 0,
  }
];

const groceryProducts = {};

// API URL for SQLite / PostgreSQL backend
const API_URL = import.meta.env.VITE_API_URL ? `${import.meta.env.VITE_API_URL}/grocery` : '/api/grocery';

// Custom SVG Dome Icon matching the reference image
const DomeIcon = () => (
  <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M2 19h20v1H2v-1zm10-15C6.48 4 2 8.48 2 14h20c0-5.52-4.48-10-10-10zm0-2a1 1 0 100 2 1 1 0 000-2z" fill="currentColor"/>
  </svg>
);

// Custom Tooltip for the Recharts Line Graph
const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    const date = new Date(label);
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const formattedDate = `${days[date.getDay()]}, ${months[date.getMonth()]} ${date.getDate()}`;
    
    return (
      <div style={{
        backgroundColor: '#1f222a',
        border: '1px solid #2c2f3d',
        borderRadius: '10px',
        padding: '10px 14px',
        boxShadow: '0 4px 15px rgba(0,0,0,0.4)',
        fontFamily: 'var(--font-family)',
        fontSize: '12px'
      }}>
        <div style={{ fontWeight: '600', color: '#fff', marginBottom: '6px' }}>{formattedDate}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--accent-blue)', marginBottom: '3px' }}>
          <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: 'var(--accent-blue)', display: 'inline-block' }}></span>
          <span>Orders: {payload[0].value}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--accent-green)' }}>
          <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: 'var(--accent-green)', display: 'inline-block' }}></span>
          <span>Total Bill: ₹{payload[1]?.value.toLocaleString()}</span>
        </div>
      </div>
    );
  }
  return null;
};

export default function GroceryApp({ onReturnToSelector }) {
  const [currentView, setCurrentView] = useState('home'); // 'home', 'orders', or 'payments'
  const [activeCategory, setActiveCategory] = useState('vegetables');
  const [searchQuery, setSearchQuery] = useState('');
  
  // Theme State
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'dark');

  // Cart & Customer state
  const [cart, setCart] = useState([]);
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [customerName, setCustomerName] = useState('Customer Name');
  const [customerPhone, setCustomerPhone] = useState('N/A');
  const [tableNo, setTableNo] = useState('N/A');
  const [isEditingCustomer, setIsEditingCustomer] = useState(false);

  const [restaurantName, setRestaurantName] = useState(() => localStorage.getItem('grocery_name') || 'FreshMart');
  const [restaurantLogo, setRestaurantLogo] = useState(() => localStorage.getItem('grocery_logo') || '');
  const [restaurantAddress, setRestaurantAddress] = useState(() => localStorage.getItem('grocery_address') || '');
  const [showRestroSettingsModal, setShowRestroSettingsModal] = useState(false);
  const [tempRestroName, setTempRestroName] = useState('FreshMart');
  const [tempRestroLogo, setTempRestroLogo] = useState('');
  const [tempRestroAddress, setTempRestroAddress] = useState('');
  const [tempCustomer, setTempCustomer] = useState('');
  const [tempPhone, setTempPhone] = useState('');
  const [tempTable, setTempTable] = useState('');

  // Editing order & hover states
  const [editingOrderId, setEditingOrderId] = useState(null);
  const [editingOriginalTableNo, setEditingOriginalTableNo] = useState(null);
  const [hoveredTableNo, setHoveredTableNo] = useState(null);

  // Dynamic Menu States
  const [menuCategories, setMenuCategories] = useState(() => {
    const saved = localStorage.getItem('grocery_menu_categories');
    let cats = saved ? JSON.parse(saved) : [];
    // Reset if it contains old seeded categories
    if (cats.some(c => c.id === 'vegetables' || c.id === 'dairy')) {
      cats = [];
      localStorage.removeItem('grocery_menu_categories');
      localStorage.removeItem('grocery_menu_products');
    }
    return cats;
  });

  const [menuProducts, setMenuProducts] = useState(() => {
    const saved = localStorage.getItem('grocery_menu_products');
    let prods = saved ? JSON.parse(saved) : {};
    // Reset if it contains old seeded products
    if (prods.vegetables || Object.keys(prods).some(k => k.startsWith('g') && !isNaN(k.substring(1)))) {
      prods = {};
    }
    return prods;
  });

  // Sync to localStorage
  useEffect(() => {
    localStorage.setItem('grocery_menu_categories', JSON.stringify(menuCategories));
  }, [menuCategories]);

  useEffect(() => {
    localStorage.setItem('grocery_menu_products', JSON.stringify(menuProducts));
  }, [menuProducts]);

  // Menu Management Modal States
  const [showMenuEditorModal, setShowMenuEditorModal] = useState(false);
  const [editorAction, setEditorAction] = useState('add'); // 'add' or 'remove'
  const [editorTarget, setEditorTarget] = useState('category'); // 'category' or 'product'
  
  // Category Form Inputs
  const [newCatName, setNewCatName] = useState('');
  const [newCatEmoji, setNewCatEmoji] = useState('🍕');
  const [newCatColor, setNewCatColor] = useState('#FF9F43');
  
  // Product Form Inputs
  const [newProdName, setNewProdName] = useState('');
  const [newProdPrice, setNewProdPrice] = useState('');
  const [newProdEmoji, setNewProdEmoji] = useState('🍛');
  const [newProdCategoryId, setNewProdCategoryId] = useState('');
  const [newProdStock, setNewProdStock] = useState('10');
  const [newProdUnit, setNewProdUnit] = useState('count');
  const [inputValues, setInputValues] = useState({});
  
  // Remove Selections
  const [removeCategoryId, setRemoveCategoryId] = useState('');
  const [removeProductId, setRemoveProductId] = useState('');
  const [removeProductCategoryId, setRemoveProductCategoryId] = useState('');

  // Dropdown options default syncer
  useEffect(() => {
    if (showMenuEditorModal) {
      const normalCats = menuCategories.filter(c => c.id !== 'favourites');
      if (normalCats.length > 0) {
        if (!newProdCategoryId || !normalCats.some(c => c.id === newProdCategoryId)) {
          setNewProdCategoryId(normalCats[0].id);
        }
        if (!removeCategoryId || !normalCats.some(c => c.id === removeCategoryId)) {
          setRemoveCategoryId(normalCats[0].id);
        }
        if (!removeProductCategoryId || !normalCats.some(c => c.id === removeProductCategoryId)) {
          setRemoveProductCategoryId(normalCats[0].id);
          const prods = menuProducts[normalCats[0].id] || [];
          if (prods.length > 0) {
            setRemoveProductId(prods[0].id);
          } else {
            setRemoveProductId('');
          }
        }
      } else {
        setNewProdCategoryId('');
        setRemoveCategoryId('');
        setRemoveProductCategoryId('');
        setRemoveProductId('');
      }
    }
  }, [showMenuEditorModal, menuCategories, menuProducts, newProdCategoryId, removeCategoryId, removeProductCategoryId]);

  // Auto-sync products selection on category change inside remover dropdown
  useEffect(() => {
    if (removeProductCategoryId) {
      const prods = menuProducts[removeProductCategoryId] || [];
      if (prods.length > 0) {
        setRemoveProductId(prods[0].id);
      } else {
        setRemoveProductId('');
      }
    }
  }, [removeProductCategoryId, menuProducts]);
  const [tables, setTables] = useState(() => {
    const saved = localStorage.getItem('pos_tables');
    if (saved) return JSON.parse(saved);
    const defaultSeats = [4, 6, 6, 6, 3, 2, 3, 3, 6, 3, 6, 3, 6, 2, 3];
    const initialTables = [];
    for (let i = 1; i <= 15; i++) {
      initialTables.push({
        number: i,
        status: 'Available',
        customerName: '',
        seats: defaultSeats[(i - 1) % defaultSeats.length]
      });
    }
    return initialTables;
  });

  useEffect(() => {
    localStorage.setItem('pos_tables', JSON.stringify(tables));
  }, [tables]);

  const [currentTime, setCurrentTime] = useState('');
  const [selectedCartItemId, setSelectedCartItemId] = useState(null);

  // Coupon State
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState('');
  const [couponError, setCouponError] = useState('');

  // Date Range Picker State
  const [showCalendar, setShowCalendar] = useState(false);
  const [startDate, setStartDate] = useState(null);
  const [endDate, setEndDate] = useState(null);
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 1);
    return d;
  });

  // Database-driven state
  const [ordersLog, setOrdersLog] = useState([]);
  const [activePeriod, setActivePeriod] = useState('7D'); // '7D', '2W', '4W', '3M', '1Y'
  const [selectedHistoryOrder, setSelectedHistoryOrder] = useState(null);

  // Modals state
  const [modalType, setModalType] = useState(null); // 'order_placed' or 'receipt' or null
  const [orderId, setOrderId] = useState(101);
  const [toastMessage, setToastMessage] = useState(null);

  // Favourites state
  const [favourites, setFavourites] = useState(() => {
    const saved = localStorage.getItem('favourites');
    return saved ? JSON.parse(saved) : [];
  });

  useEffect(() => {
    localStorage.setItem('favourites', JSON.stringify(favourites));
  }, [favourites]);

  const toggleFavourite = (productId) => {
    setFavourites(prev => {
      if (prev.includes(productId)) {
        showToast('Removed from Favourites');
        return prev.filter(id => id !== productId);
      } else {
        showToast('Added to Favourites');
        return [...prev, productId];
      }
    });
  };

  // Map item counts on category cards dynamically (Favourites tracks favourites.length)
  const categoriesWithCounts = useMemo(() => {
    return menuCategories.map(cat => {
      if (cat.id === 'favourites') {
        const allProducts = Object.values(menuProducts).flat();
        const seenIds = new Set();
        const existingCount = allProducts.filter(p => {
          if (favourites.includes(p.id) && !seenIds.has(p.id)) {
            seenIds.add(p.id);
            return true;
          }
          return false;
        }).length;
        return { ...cat, itemCount: existingCount };
      }
      const count = menuProducts[cat.id]?.length || 0;
      return { ...cat, itemCount: count };
    });
  }, [menuCategories, menuProducts, favourites]);

  // Sync theme with body
  useEffect(() => {
    if (theme === 'light') {
      document.body.classList.add('light-theme');
    } else {
      document.body.classList.remove('light-theme');
    }
    localStorage.setItem('theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prev => prev === 'dark' ? 'light' : 'dark');
  };

  // Close calendar popup on global click
  useEffect(() => {
    const handleOutsideClick = () => {
      setShowCalendar(false);
    };
    window.addEventListener('click', handleOutsideClick);
    return () => window.removeEventListener('click', handleOutsideClick);
  }, []);

  // Fetch orders and analytics from local Express server
  const fetchOrders = async () => {
    try {
      const res = await fetch(`${API_URL}/orders`);
      if (res.ok) {
        const data = await res.json();
        setOrdersLog(data);
        // If viewing orders and nothing selected yet, select the first order
        if (data.length > 0 && !selectedHistoryOrder) {
          setSelectedHistoryOrder(data[0]);
        }
      }
    } catch (err) {
      console.error('Failed to fetch orders from local backend:', err);
    }
  };

  const fetchAnalytics = async (period) => {
    try {
      const res = await fetch(`${API_URL}/orders/analytics?period=${period}`);
      if (res.ok) {
        const data = await res.json();
        setAnalyticsData(data);
      }
    } catch (err) {
      console.error('Failed to fetch analytics from local backend:', err);
    }
  };

  // Initial loads and updates on period changes
  useEffect(() => {
    fetchOrders();
  }, [activePeriod]);

  // Update local clock dynamically
  useEffect(() => {
    const updateTime = () => {
      const date = new Date();
      const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
      const month = monthNames[date.getMonth()];
      const day = date.getDate();
      const year = date.getFullYear();
      let hours = date.getHours();
      const minutes = String(date.getMinutes()).padStart(2, '0');
      const seconds = String(date.getSeconds()).padStart(2, '0');
      const ampm = hours >= 12 ? 'PM' : 'AM';
      hours = hours % 12;
      hours = hours ? hours : 12; // the hour '0' should be '12'
      const timeStr = `${hours}:${minutes}:${seconds} ${ampm}`;
      const dateStr = `${month} ${day}, ${year}`;
      setCurrentTime(`${dateStr} at ${timeStr}`);
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  // Coupon Handlers
  const handleApplyCoupon = () => {
    const code = couponInput.trim().toUpperCase();
    if (code === 'SAVE10' || code === 'WELCOME' || code === 'FREE50') {
      setAppliedCoupon(code);
      setCouponError('');
      showToast(`Coupon ${code} applied successfully!`);
    } else {
      setCouponError('Invalid Coupon Code');
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon('');
    setCouponInput('');
    setCouponError('');
    showToast('Coupon removed');
  };

  

  // Format order card Date & Time separately
  const formatOrderCardDateTime = (dateStr) => {
    if (!dateStr) return { date: '', time: '' };
    const d = new Date(dateStr.replace(' ', 'T'));
    const monthNames = ['Jun', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const month = monthNames[d.getMonth()];
    const day = d.getDate();
    const year = d.getFullYear();
    let hr = d.getHours();
    const min = String(d.getMinutes()).padStart(2, '0');
    const ampm = hr >= 12 ? 'PM' : 'AM';
    hr = hr % 12;
    hr = hr ? hr : 12;
    return {
      date: `${day} ${month} ${year}`,
      time: `${String(hr).padStart(2, '0')}:${min} ${ampm}`
    };
  };

  // Filtered Orders & Payments List (based on Date range picker calendar or period buttons)
  const filteredOrders = useMemo(() => {
    let list = ordersLog;

    // Filter by date picker selection or activePeriod
    if (startDate && endDate) {
      const start = new Date(startDate);
      start.setHours(0,0,0,0);
      const end = new Date(endDate);
      end.setHours(23,59,59,999);
      list = list.filter(o => {
        const d = new Date(o.created_at.replace(' ', 'T'));
        return d >= start && d <= end;
      });
    } else if (activePeriod && !startDate) {
      let limitDays = 7;
      if (activePeriod === '2W') limitDays = 14;
      else if (activePeriod === '4W') limitDays = 28;
      else if (activePeriod === '3M') limitDays = 90;
      else if (activePeriod === '1Y') limitDays = 365;

      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - limitDays);
      cutoff.setHours(0,0,0,0);
      list = list.filter(o => {
        const d = new Date(o.created_at.replace(' ', 'T'));
        return d >= cutoff;
      });
    }

    // Filter by Search Query
    if (searchQuery.trim()) {
      list = list.filter(o => 
        o.customer_name.toLowerCase().includes(searchQuery.toLowerCase()) || 
        String(o.id).includes(searchQuery)
      );
    }

    return list;
  }, [ordersLog, searchQuery, startDate, endDate, activePeriod]);

  const filteredPayments = useMemo(() => {
    return filteredOrders;
  }, [filteredOrders]);

  // Dynamic Recharts data built directly in client state
  const dynamicAnalyticsData = useMemo(() => {
    let dateList = [];
    const today = new Date();
    
    if (startDate && endDate) {
      const start = new Date(startDate);
      const end = new Date(endDate);
      const curr = new Date(start);
      let count = 0;
      while (curr <= end && count < 365) {
        const y = curr.getFullYear();
        const m = String(curr.getMonth() + 1).padStart(2, '0');
        const d = String(curr.getDate()).padStart(2, '0');
        dateList.push(`${y}-${m}-${d}`);
        curr.setDate(curr.getDate() + 1);
        count++;
      }
    } else {
      let limitDays = 7;
      if (activePeriod === '2W') limitDays = 14;
      else if (activePeriod === '4W') limitDays = 28;
      else if (activePeriod === '3M') limitDays = 90;
      else if (activePeriod === '1Y') limitDays = 365;

      for (let i = limitDays - 1; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(today.getDate() - i);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        dateList.push(`${y}-${m}-${day}`);
      }
    }

    const ordersMap = {};
    ordersLog.forEach(order => {
      if (!order.created_at) return;
      const dateKey = order.created_at.split(' ')[0];
      if (!ordersMap[dateKey]) {
        ordersMap[dateKey] = { count: 0, total: 0 };
      }
      ordersMap[dateKey].count += 1;
      ordersMap[dateKey].total += order.total;
    });

    return dateList.map(dateStr => {
      const data = ordersMap[dateStr] || { count: 0, total: 0 };
      return {
        date: dateStr,
        orders: data.count,
        totalBill: Math.round(data.total)
      };
    });
  }, [ordersLog, activePeriod, startDate, endDate]);

  // Excel Export Handler using SheetJS
  const handleExportExcel = () => {
    if (filteredPayments.length === 0) {
      showToast('No payment records to export.');
      return;
    }
    
    const exportData = filteredPayments.map(p => {
      const dt = formatOrderCardDateTime(p.created_at);
      return {
        'Date & Time': `${dt.date} ${dt.time}`,
        'Customer Name': p.customer_name,
        'Number': p.customer_phone || 'N/A',
        'Amount': `₹${Math.round(p.total)}`,
        'Payment Method': p.payment_method
      };
    });
    
    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Payments");
    XLSX.writeFile(workbook, "payments_report.xlsx");
    showToast("Excel spreadsheet downloaded successfully!");
  };

  // Calendar days calculation helpers
  const getCalendarDays = (year, monthIndex) => {
    const firstDay = new Date(year, monthIndex, 1).getDay(); // 0 = Sunday
    const totalDays = new Date(year, monthIndex + 1, 0).getDate();
    const prevMonthTotalDays = new Date(year, monthIndex, 0).getDate();
    
    const days = [];
    
    // Previous month padding days
    for (let i = firstDay - 1; i >= 0; i--) {
      const d = prevMonthTotalDays - i;
      const prevMonth = monthIndex === 0 ? 11 : monthIndex - 1;
      const prevYear = monthIndex === 0 ? year - 1 : year;
      days.push({ day: d, month: prevMonth, year: prevYear, isPadding: true });
    }
    
    // Current month days
    for (let d = 1; d <= totalDays; d++) {
      days.push({ day: d, month: monthIndex, year, isPadding: false });
    }
    
    // Next month padding days
    const remaining = 42 - days.length;
    for (let d = 1; d <= remaining; d++) {
      const nextMonth = monthIndex === 11 ? 0 : monthIndex + 1;
      const nextYear = monthIndex === 11 ? year + 1 : year;
      days.push({ day: d, month: nextMonth, year: nextYear, isPadding: true });
    }
    
    return days;
  };

  const toggleCalendar = (e) => {
    e.stopPropagation();
    setShowCalendar(prev => !prev);
  };

  const datePickerText = useMemo(() => {
    if (startDate && endDate) {
      const opt = { day: 'numeric', month: 'short' };
      return `${startDate.toLocaleDateString('en-US', opt)} - ${endDate.toLocaleDateString('en-US', opt)}`;
    }
    if (startDate) {
      return startDate.toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
    }
    return 'Select Date Range';
  }, [startDate, endDate]);

  // Calendar Dropdown Popover Renderer
  const renderCalendarPopup = () => {
    if (!showCalendar) return null;
    
    const leftMonth = calendarMonth.getMonth();
    const leftYear = calendarMonth.getFullYear();
    
    const rightMonthIndex = leftMonth === 11 ? 0 : leftMonth + 1;
    const rightYear = leftMonth === 11 ? leftYear + 1 : leftYear;
    
    const leftMonthName = new Date(leftYear, leftMonth, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    const rightMonthName = new Date(rightYear, rightMonthIndex, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    
    const leftDays = getCalendarDays(leftYear, leftMonth);
    const rightDays = getCalendarDays(rightYear, rightMonthIndex);
    
    const handleDayClick = (dayObj) => {
      if (dayObj.isPadding) return;
      const clickedDate = new Date(dayObj.year, dayObj.month, dayObj.day);
      
      if (!startDate || (startDate && endDate)) {
        setStartDate(clickedDate);
        setEndDate(null);
      } else {
        if (clickedDate < startDate) {
          setStartDate(clickedDate);
        } else {
          setEndDate(clickedDate);
          setActivePeriod(''); // Clear D button highlight
        }
      }
    };
    
    const handlePrevMonth = () => {
      const d = new Date(calendarMonth);
      d.setMonth(d.getMonth() - 1);
      setCalendarMonth(d);
    };
    
    const handleNextMonth = () => {
      const d = new Date(calendarMonth);
      d.setMonth(d.getMonth() + 1);
      setCalendarMonth(d);
    };
    
    const isSelected = (dayObj) => {
      if (dayObj.isPadding) return false;
      const d = new Date(dayObj.year, dayObj.month, dayObj.day);
      if (startDate && d.getTime() === startDate.getTime()) return true;
      if (endDate && d.getTime() === endDate.getTime()) return true;
      return false;
    };
    
    const isInRange = (dayObj) => {
      if (dayObj.isPadding) return false;
      if (!startDate || !endDate) return false;
      const d = new Date(dayObj.year, dayObj.month, dayObj.day);
      return d > startDate && d < endDate;
    };
    
    const handleReset = () => {
      setStartDate(null);
      setEndDate(null);
      setActivePeriod('7D');
    };
    
    return (
      <div className="calendar-dropdown-menu" onClick={(e) => e.stopPropagation()}>
        <div className="calendar-months-container">
          {/* Left Month */}
          <div className="calendar-month-block">
            <div className="calendar-month-header">
              <button onClick={handlePrevMonth} style={{ color: '#ffffff', fontSize: '14px', fontWeight: 'bold' }}>&lt;</button>
              <span>{leftMonthName}</span>
              <span style={{ width: '16px' }}></span>
            </div>
            
            <div className="calendar-weekdays">
              {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(w => <div key={w}>{w}</div>)}
            </div>
            
            <div className="calendar-days-grid">
              {leftDays.map((d, idx) => (
                <div 
                  key={idx} 
                  onClick={() => handleDayClick(d)}
                  className={`calendar-day-cell ${d.isPadding ? 'padding-day' : ''} ${isSelected(d) ? 'selected-endpoint' : ''} ${isInRange(d) ? 'in-range' : ''}`}
                >
                  {d.day}
                </div>
              ))}
            </div>
          </div>
          
          {/* Right Month */}
          <div className="calendar-month-block">
            <div className="calendar-month-header">
              <span style={{ width: '16px' }}></span>
              <span>{rightMonthName}</span>
              <button onClick={handleNextMonth} style={{ color: '#ffffff', fontSize: '14px', fontWeight: 'bold' }}>&gt;</button>
            </div>
            
            <div className="calendar-weekdays">
              {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(w => <div key={w}>{w}</div>)}
            </div>
            
            <div className="calendar-days-grid">
              {rightDays.map((d, idx) => (
                <div 
                  key={idx} 
                  onClick={() => handleDayClick(d)}
                  className={`calendar-day-cell ${d.isPadding ? 'padding-day' : ''} ${isSelected(d) ? 'selected-endpoint' : ''} ${isInRange(d) ? 'in-range' : ''}`}
                >
                  {d.day}
                </div>
              ))}
            </div>
          </div>
        </div>
        
        <div className="calendar-footer">
          <div className="calendar-range-text">
            {startDate ? (
              <>
                Selected: <strong>{startDate.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })}</strong>
                {endDate && (
                  <>
                    {' to '}
                    <strong>{endDate.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })}</strong>
                  </>
                )}
              </>
            ) : (
              'Choose date range...'
            )}
          </div>
          
          <div style={{ display: 'flex', gap: '8px' }}>
            <button className="calendar-action-btn" onClick={handleReset} style={{ backgroundColor: '#1f2229', color: '#ffffff' }}>
              Reset
            </button>
            <button className="calendar-action-btn" onClick={() => setShowCalendar(false)}>
              Apply
            </button>
          </div>
        </div>
      </div>
    );
  };

  // Scroll active item to view
  useEffect(() => {
    if (selectedCartItemId) {
      const element = document.getElementById(`order-item-${selectedCartItemId}`);
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
      const timer = setTimeout(() => {
        setSelectedCartItemId(null);
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [selectedCartItemId]);

  // Dynamic Popular Dishes based on sales history
  const popularDishes = useMemo(() => {
    const counts = {};
    const allProducts = Object.values(menuProducts).flat();
    ordersLog.forEach(order => {
      if (order.items) {
        order.items.forEach(item => {
          if (!counts[item.name]) {
            const foundProd = allProducts.find(p => p.name === item.name);
            const emoji = foundProd ? foundProd.emoji : '🍛';
            counts[item.name] = { name: item.name, count: 0, price: item.price, emoji };
          }
          counts[item.name].count += item.quantity;
        });
      }
    });
    return Object.values(counts)
      .sort((a, b) => b.count - a.count)
      .slice(0, 7);
  }, [ordersLog, menuProducts]);

  // Helper for order status
  const getOrderStatus = (order) => {
    return order.status || 'Completed';
  };

  // Order Summary Calculations
  const orderSummary = useMemo(() => {
    let total = ordersLog.length;
    let completed = 0;
    let pending = 0;
    let cancelled = 0;
    let refunded = 0;

    ordersLog.forEach(o => {
      const status = o.status || 'Completed';
      if (status === 'Completed') completed++;
      else if (status === 'Pending') pending++;
      else if (status === 'Cancelled') cancelled++;
      else if (status === 'Refunded') refunded++;
    });

    return { total, completed, pending, cancelled, refunded };
  }, [ordersLog]);

  // Payment Breakdown Calculations
  const paymentBreakdown = useMemo(() => {
    let cashTotal = 0;
    let cardTotal = 0;
    let upiTotal = 0;
    let walletTotal = 0;

    ordersLog.forEach(o => {
      if (o.payment_method === 'Cash') {
        cashTotal += o.total;
      } else if (o.payment_method === 'Card') {
        cardTotal += o.total;
      } else {
        // Online: distribute deterministically to UPI and Wallet
        if (o.id % 2 === 0) {
          upiTotal += o.total;
        } else {
          walletTotal += o.total;
        }
      }
    });

    const grandTotal = cashTotal + cardTotal + upiTotal + walletTotal || 1;
    const cashPct = Math.round((cashTotal / grandTotal) * 100);
    const upiPct = Math.round((upiTotal / grandTotal) * 100);
    const cardPct = Math.round((cardTotal / grandTotal) * 100);
    const walletPct = Math.max(0, 100 - cashPct - upiPct - cardPct); // Ensure it adds up exactly to 100%

    return {
      cash: { amount: Math.round(cashTotal), pct: Math.max(0, cashPct) },
      upi: { amount: Math.round(upiTotal), pct: Math.max(0, upiPct) },
      card: { amount: Math.round(cardTotal), pct: Math.max(0, cardPct) },
      wallet: { amount: Math.round(walletTotal), pct: Math.max(0, walletPct) }
    };
  }, [ordersLog]);

  // Recent Activity Feed Calculations
  const recentActivities = useMemo(() => {
    const list = [];
    ordersLog.forEach(o => {
      const dt = formatOrderCardDateTime(o.created_at);
      const timeStr = `${dt.date} • ${dt.time}`;
      const status = getOrderStatus(o);
      
      if (status === 'Refunded') {
        list.push({
          id: `ref-${o.id}`,
          type: 'refund',
          title: `Order #${o.id} refunded`,
          time: timeStr,
          statusText: 'Refunded',
          statusType: 'error'
        });
      } else if (status === 'Cancelled') {
        list.push({
          id: `can-${o.id}`,
          type: 'cancel',
          title: `Order #${o.id} cancelled`,
          time: timeStr,
          statusText: 'Cancelled',
          statusType: 'error'
        });
      } else {
        list.push({
          id: `comp-${o.id}`,
          type: 'complete',
          title: `Order #${o.id} completed`,
          time: timeStr,
          statusText: 'Success',
          statusType: 'success'
        });
        list.push({
          id: `pay-${o.id}`,
          type: 'payment',
          title: `Payment received ₹${Math.round(o.total)}`,
          time: timeStr,
          statusText: 'Received',
          statusType: 'success'
        });
      }

      if (o.customer_name && o.customer_name !== 'Customer Name') {
        list.push({
          id: `cust-${o.id}`,
          type: 'customer',
          title: `New customer: ${o.customer_name}`,
          time: timeStr,
          statusText: 'Added',
          statusType: 'info'
        });
      }

      if (o.table_no) {
        list.push({
          id: `tab-${o.id}`,
          type: 'table',
          title: `Table #${o.table_no} closed`,
          time: timeStr,
          statusText: 'Closed',
          statusType: 'info'
        });
      }
    });

    // Take the latest 8 activities
    return list.slice(0, 8);
  }, [ordersLog]);

  // Filter products globally when search is active
  const filteredProducts = useMemo(() => {
    let list = [];
    if (activeCategory === 'favourites') {
      const allProducts = Object.values(menuProducts).flat();
      // De-duplicate if same product exists in multiple mock categories
      const seenIds = new Set();
      const uniqueList = [];
      allProducts.forEach(p => {
        if (!seenIds.has(p.id) && favourites.includes(p.id)) {
          seenIds.add(p.id);
          uniqueList.push(p);
        }
      });
      list = uniqueList;
    } else {
      list = menuProducts[activeCategory] || [];
    }

    if (!searchQuery.trim()) {
      return list;
    }
    return list.filter(product => 
      product.name.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [activeCategory, searchQuery, favourites, menuProducts]);

  // Add product to cart
  const handleProductClick = (product) => {
    let quantityChanged = false;
    let maxLimitExceeded = false;
    const maxStock = product.stock ?? 10;
    const unit = product.unit || 'count';

    setInputValues(prev => {
      const next = { ...prev };
      delete next[product.id];
      return next;
    });

    setCart(prevCart => {
      const existingItem = prevCart.find(item => item.id === product.id);
      if (existingItem) {
        let nextQty = existingItem.quantity;
        if (unit === 'kg' || unit === 'liter') {
          if (nextQty < 0.25) {
            nextQty = 0.25;
          } else if (nextQty < 0.5) {
            nextQty = 0.5;
          } else if (nextQty < 0.75) {
            nextQty = 0.75;
          } else if (nextQty < 1.0) {
            nextQty = 1.0;
          } else {
            nextQty = Math.floor(nextQty) + 1.0;
          }
        } else {
          // Standard integer count increments
          nextQty = Math.floor(nextQty) + 1.0;
        }

        if (nextQty > maxStock) {
          maxLimitExceeded = true;
          return prevCart;
        }
        quantityChanged = true;
        return prevCart.map(item => 
          item.id === product.id ? { ...item, quantity: nextQty } : item
        );
      } else {
        let initialQty = 1.0;
        if (initialQty > maxStock) {
          maxLimitExceeded = true;
          return prevCart;
        }
        quantityChanged = true;
        return [...prevCart, { ...product, quantity: initialQty }];
      }
    });

    if (maxLimitExceeded) {
      showToast(`Cannot exceed available stock (${maxStock})`);
    } else if (quantityChanged) {
      setSelectedCartItemId(product.id);
      showToast(`Updated ${product.name} quantity`);
    }
  };

  // Decrement quantity
  const handleDecrementProduct = (productId) => {
    setInputValues(prev => {
      const next = { ...prev };
      delete next[productId];
      return next;
    });

    setCart(prevCart => {
      const existingItem = prevCart.find(item => item.id === productId);
      const allProducts = Object.values(menuProducts).flat();
      const product = allProducts.find(p => p.id === productId);
      const unit = product?.unit || 'count';

      if (!existingItem) {
        // If not in cart, clicking decrement from the default '1' should add it to cart with '0.5' for kg/liter
        if (unit === 'kg' || unit === 'liter') {
          if (product) {
            return [...prevCart, { ...product, quantity: 0.5 }];
          }
        }
        return prevCart;
      }
      
      let nextQty = existingItem.quantity;
      if (unit === 'kg' || unit === 'liter') {
        if (nextQty > 1.0) {
          nextQty = nextQty - 1.0;
        } else if (nextQty > 0.75) {
          nextQty = 0.75;
        } else if (nextQty > 0.5) {
          nextQty = 0.5;
        } else if (nextQty > 0.25) {
          nextQty = 0.25;
        } else {
          nextQty = 0;
        }
      } else {
        // Count unit decrement
        nextQty = Math.floor(nextQty) - 1.0;
      }

      if (nextQty <= 0) {
        return prevCart.filter(item => item.id !== productId);
      } else {
        return prevCart.map(item => 
          item.id === productId ? { ...item, quantity: nextQty } : item
        );
      }
    });
  };

  const getProductQuantity = (productId) => {
    const item = cart.find(item => item.id === productId);
    return item ? item.quantity : 0;
  };

  const handleRemoveItem = (productId, name) => {
    setInputValues(prev => {
      const next = { ...prev };
      delete next[productId];
      return next;
    });
    setCart(prevCart => prevCart.filter(item => item.id !== productId));
    showToast(`Removed ${name} from order`);
  };

  const showToast = (message) => {
    setToastMessage(message);
    setTimeout(() => {
      setToastMessage(null);
    }, 2500);
  };

  // Calculations
  const subtotal = useMemo(() => {
    return cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
  }, [cart]);

  const taxRate = 0.0525;
  const taxAmount = Math.round(subtotal * taxRate);
  
  const discountAmount = useMemo(() => {
    if (appliedCoupon === 'SAVE10') return Math.round(subtotal * 0.10);
    if (appliedCoupon === 'WELCOME') return Math.round(subtotal * 0.15);
    if (appliedCoupon === 'FREE50') return Math.min(subtotal, 50);
    return 0;
  }, [appliedCoupon, subtotal]);

  const totalAmount = useMemo(() => {
    return Math.max(0, subtotal + taxAmount - discountAmount);
  }, [subtotal, taxAmount, discountAmount]);

  const totalItemsCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  // Customer Editor
  const startEditingCustomer = () => {
    setTempCustomer(customerName);
    setTempPhone(customerPhone);
    setTempTable(tableNo);
    setIsEditingCustomer(true);
  };

  const saveCustomerInfo = (e) => {
    e.preventDefault();
    if (tempCustomer.trim()) setCustomerName(tempCustomer);
    setCustomerPhone(tempPhone);
    if (tempTable.trim()) setTableNo(tempTable);
    setIsEditingCustomer(false);
  };

  // Add Category Handler
  const handleAddCategory = () => {
    if (!newCatName.trim()) {
      showToast('Please enter a category name');
      return;
    }
    const catId = newCatName.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-');
    if (menuCategories.some(c => c.id === catId)) {
      showToast('Category already exists!');
      return;
    }
    const newCategory = {
      id: catId,
      name: newCatName.trim(),
      emoji: newCatEmoji.trim() || '🍔',
      color: newCatColor || '#5C55C4',
      itemCount: 0
    };
    setMenuCategories(prev => {
      if (prev.length === 0 || (prev.length === 1 && prev[0].id === 'favourites')) {
        setActiveCategory(catId);
      }
      return [...prev, newCategory];
    });
    setMenuProducts(prev => ({
      ...prev,
      [catId]: []
    }));
    showToast(`Category "${newCatName}" added!`);
    setNewCatName('');
    setShowMenuEditorModal(false);
  };

  // Remove Category Handler
  const handleRemoveCategory = () => {
    const catId = removeCategoryId;
    if (!catId) {
      showToast('Please select a category to remove');
      return;
    }
    const cat = menuCategories.find(c => c.id === catId);
    if (!cat) return;
    if (!confirm(`Are you sure you want to remove the category "${cat.name}" and all its products?`)) return;

    setMenuCategories(prev => prev.filter(c => c.id !== catId));
    setMenuProducts(prev => {
      const updated = { ...prev };
      delete updated[catId];
      return updated;
    });

    if (activeCategory === catId) {
      const remaining = menuCategories.filter(c => c.id !== catId);
      const nextCat = remaining.find(c => c.id !== 'favourites') || remaining[0];
      if (nextCat) {
        setActiveCategory(nextCat.id);
      } else {
        setActiveCategory('favourites');
      }
    }
    showToast(`Category "${cat.name}" removed!`);
    setShowMenuEditorModal(false);
  };

  // Add Product Handler
  const handleAddProduct = () => {
    const catId = newProdCategoryId;
    if (!catId) {
      showToast('Please select a category');
      return;
    }
    if (!newProdName.trim()) {
      showToast('Please enter a product name');
      return;
    }
    const priceNum = parseFloat(newProdPrice);
    if (isNaN(priceNum) || priceNum <= 0) {
      showToast('Please enter a valid price');
      return;
    }
    const stockNum = parseFloat(newProdStock);
    const newProduct = {
      id: 'prod-' + Date.now(),
      name: newProdName.trim(),
      price: priceNum,
      emoji: newProdEmoji.trim() || '🍲',
      stock: isNaN(stockNum) ? 10 : stockNum,
      unit: newProdUnit
    };
    setMenuProducts(prev => ({
      ...prev,
      [catId]: [...(prev[catId] || []), newProduct]
    }));
    showToast(`Product "${newProdName}" added!`);
    setNewProdName('');
    setNewProdPrice('');
    setNewProdStock('10');
    setNewProdUnit('count');
    setShowMenuEditorModal(false);
  };

  // Remove Product Handler
  const handleRemoveProduct = () => {
    const catId = removeProductCategoryId;
    const prodId = removeProductId;
    if (!catId || !prodId) {
      showToast('Please select category and product to remove');
      return;
    }
    const prodList = menuProducts[catId] || [];
    const product = prodList.find(p => p.id === prodId);
    if (!product) return;
    if (!confirm(`Are you sure you want to remove "${product.name}"?`)) return;

    setMenuProducts(prev => ({
      ...prev,
      [catId]: (prev[catId] || []).filter(p => p.id !== prodId)
    }));
    showToast(`Product "${product.name}" removed!`);
    setRemoveProductId('');
    setShowMenuEditorModal(false);
  };

  // Place Order (Sends POST or PUT to local Node/SQLite server)
  const handlePlaceOrder = async () => {
    if (cart.length === 0) {
      showToast('Please add items to the order first!');
      return;
    }

    const orderData = {
      customerName,
      customerPhone,
      tableNo,
      subtotal,
      tax: taxAmount,
      total: totalAmount,
      paymentMethod,
      items: cart
    };

    const isEditing = editingOrderId !== null;
    const url = isEditing ? `${API_URL}/orders/${editingOrderId}` : `${API_URL}/orders`;
    const method = isEditing ? 'PUT' : 'POST';

    try {
      const response = await fetch(url, {
        method: method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(orderData)
      });

      if (response.ok) {
        const result = await response.json();
        const resolvedOrderId = isEditing ? editingOrderId : result.order.id;
        setOrderId(resolvedOrderId);

        // Decrement product inventory stock in state
        setMenuProducts(prev => {
          const nextProducts = { ...prev };
          cart.forEach(item => {
            for (const categoryId in nextProducts) {
              const prodIdx = nextProducts[categoryId].findIndex(p => p.id === item.id);
              if (prodIdx !== -1) {
                const currentStock = nextProducts[categoryId][prodIdx].stock ?? 10;
                const newStock = Math.max(0, currentStock - item.quantity);
                nextProducts[categoryId] = [
                  ...nextProducts[categoryId].slice(0, prodIdx),
                  { ...nextProducts[categoryId][prodIdx], stock: parseFloat(newStock.toFixed(2)) },
                  ...nextProducts[categoryId].slice(prodIdx + 1)
                ];
                break;
              }
            }
          });
          return nextProducts;
        });
        
        // Mark table as Booked in Tables list
        const newTNum = parseInt(tableNo);
        const oldTNum = parseInt(editingOriginalTableNo);
        
        setTables(prev => prev.map(t => {
          // Free old table if we transferred table during edit
          if (isEditing && !isNaN(oldTNum) && oldTNum !== newTNum && t.number === oldTNum) {
            return { ...t, status: 'Available', customerName: '', customerPhone: 'N/A', orderId: null, items: [] };
          }
          // Book new table
          if (!isNaN(newTNum) && t.number === newTNum) {
            return { 
              ...t, 
              status: 'Booked', 
              customerName, 
              customerPhone, 
              orderId: resolvedOrderId, 
              items: cart 
            };
          }
          return t;
        }));

        // Reactive database fetches to update order lists and graph instantly
        await fetchOrders();
        await fetchAnalytics(activePeriod);

        setModalType('order_placed');
      } else {
        showToast(isEditing ? 'Error updating order in SQLite.' : 'Error placing order to SQLite.');
      }
    } catch (err) {
      console.error('Failed to submit order to database:', err);
      showToast('Network error placing order.');
    }
  };

  // Delete an order from database (Reactive refresh)
  const handleDeleteOrder = async (orderIdToDelete) => {
    if (!confirm('Are you sure you want to delete this order from history?')) return;
    try {
      const response = await fetch(`${API_URL}/orders/${orderIdToDelete}`, {
        method: 'DELETE'
      });
      if (response.ok) {
        showToast(`Deleted Order #${orderIdToDelete}`);
        setSelectedHistoryOrder(null);
        await fetchOrders();
        await fetchAnalytics(activePeriod);
      }
    } catch (err) {
      console.error('Failed to delete order:', err);
    }
  };

  const handleUpdateOrderStatus = async (orderId, newStatus) => {
    try {
      const response = await fetch(`${API_URL}/orders/${orderId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus })
      });
      if (response.ok) {
        showToast(`Order #${orderId} marked as ${newStatus}`);
        handleCloseModal(false);
        await fetchOrders();
        await fetchAnalytics(activePeriod);
      } else {
        showToast('Failed to update order status.');
      }
    } catch (err) {
      console.error('Failed to update order status:', err);
      showToast('Network error updating status.');
    }
  };

  const handlePrintReceipt = () => {
    if (currentView === 'home' && cart.length === 0) {
      showToast('Please add items to print receipt!');
      return;
    }
    setModalType('receipt');
  };

  const handleCloseModal = (clearCart = false) => {
    setModalType(null);
    if (clearCart) {
      setCart([]);
      setInputValues({});
      setAppliedCoupon('');
      setCouponInput('');
      setCouponError('');
      setCustomerName('Customer Name');
      setCustomerPhone('N/A');
      setTableNo('N/A');
      setEditingOrderId(null);
      setEditingOriginalTableNo(null);
    }
  };

  // Formatting utility for X-axis Dates
  const formatXAxisDate = (dateStr) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${months[d.getMonth()]} ${d.getDate()}`;
  };

  // Formatting utility for History Card Dates
  const formatHistoryCardDate = (dateStr) => {
    if (!dateStr) return '';
    // Format: "YYYY-MM-DD HH:MM:SS" -> "Jun 11, 09:30 AM"
    const d = new Date(dateStr.replace(' ', 'T'));
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const month = months[d.getMonth()];
    const day = d.getDate();
    let hr = d.getHours();
    const min = String(d.getMinutes()).padStart(2, '0');
    const ampm = hr >= 12 ? 'PM' : 'AM';
    hr = hr % 12;
    hr = hr ? hr : 12;
    return `${month} ${day}, ${hr}:${min} ${ampm}`;
  };



  return (
    <div className="pos-container" style={{ gridTemplateColumns: (currentView === 'orders' || currentView === 'payments' || currentView === 'tables' || currentView === 'admin') ? '100%' : '250px 1fr 380px' }}>
      {/* LEFT COLUMN: CATEGORIES SIDEBAR */}
      {currentView !== 'orders' && currentView !== 'payments' && currentView !== 'tables' && currentView !== 'admin' && (
        <div className="categories-sidebar">
          <div className="sidebar-brand" onClick={() => {
            setTempRestroName(restaurantName);
            setTempRestroLogo(restaurantLogo);
            setTempRestroAddress(restaurantAddress);
            setShowRestroSettingsModal(true);
          }} style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '10px' }}>
            {restaurantLogo ? (
              <img src={restaurantLogo} alt="Logo" style={{ width: '22px', height: '22px', borderRadius: '4px', objectFit: 'cover' }} />
            ) : (
              <ShoppingCart size={20} color="white" />
            )}
            <span>{restaurantName}</span>
          </div>
          
          <div className="sidebar-section-label">Categories</div>
          <div className="sidebar-section-label" style={{ fontSize: '10px', marginTop: '2px', opacity: 0.5 }}>Products Catalog</div>
          
          <div className="categories-list-vertical">
            {categoriesWithCounts.map((category) => (
              <button 
                key={category.id} 
                className={`sidebar-category-card ${activeCategory === category.id ? 'active' : ''}`}
                style={{ backgroundColor: category.color }}
                onClick={() => {
                  setActiveCategory(category.id);
                  setSearchQuery('');
                  setCurrentView('home');
                }}
              >
                <div className="sidebar-category-left">
                  <span className="sidebar-category-icon">{category.emoji}</span>
                  <div className="sidebar-category-details">
                    <span className="sidebar-category-name">{category.name}</span>
                    <span className="sidebar-category-count">{category.itemCount} Items</span>
                  </div>
                </div>
                <div className="sidebar-category-radio"></div>
              </button>
            ))}
          </div>
        </div>
      )}
      
      {/* Toast Alert */}
      {toastMessage && (
        <div style={{
          position: 'fixed',
          top: '20px',
          left: '50%',
          transform: 'translateX(-50%)',
          backgroundColor: 'var(--accent-green)',
          color: 'white',
          padding: '12px 24px',
          borderRadius: '30px',
          boxShadow: '0 8px 20px rgba(0,0,0,0.3)',
          zIndex: 2000,
          fontWeight: '600',
          fontSize: '14px',
          transition: 'all 0.3s ease'
        }}>
          {toastMessage}
        </div>
      )}

      {/* CENTER COLUMN: PRODUCTS AREA */}
      <div className="products-center">
        {/* Top Bar */}
        <div className="top-bar">
          {/* Light/Dark mode toggle at top-left of center column */}
          {/* Column 1: Left aligned actions */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button 
              onClick={toggleTheme}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: 'var(--bg-secondary)',
                border: '1px solid var(--border-color)',
                width: '36px',
                height: '36px',
                borderRadius: '50%',
                color: 'var(--text-primary)',
                cursor: 'pointer'
              }}
              title="Toggle Light/Dark Theme"
            >
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>

            <button 
              onClick={onReturnToSelector}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: 'var(--bg-secondary)',
                border: '1px solid var(--border-color)',
                width: '36px',
                height: '36px',
                borderRadius: '50%',
                color: 'var(--text-primary)',
                cursor: 'pointer'
              }}
              title="Switch POS Workspace"
            >
              <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M8 9h8m0 0l-3-3m3 3l-3 3M16 15H8m0 0l3-3m-3 3l3 3" />
              </svg>
            </button>
          </div>
          
          {/* Column 2: Center Search */}
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <div className="search-bar" style={{ width: '380px' }}>
              <Search size={18} color="var(--text-secondary)" />
              <input 
                type="text" 
                placeholder={currentView === 'home' ? "Search products..." : "Search past orders..."}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          {/* Column 3: Right Profile */}
          <div className="top-bar-right" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div 
              className="profile-avatar" 
              onClick={() => setCurrentView('admin')} 
              style={{ 
                color: 'var(--text-primary)', 
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: 'var(--bg-secondary)',
                border: '1px solid var(--border-color)',
                width: '36px',
                height: '36px',
                borderRadius: '50%'
              }}
              title="Open Admin Panel"
            >
              <User size={18} />
            </div>

            {/* +/- Menu Editor Button */}
            <button 
              onClick={() => setShowMenuEditorModal(true)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: 'var(--bg-secondary)',
                border: '1px solid var(--border-color)',
                width: '36px',
                height: '36px',
                borderRadius: '50%',
                color: 'var(--text-primary)',
                cursor: 'pointer'
              }}
              title="Menu Management"
            >
              <span style={{ fontSize: '16px', fontWeight: 'bold' }}>+/-</span>
            </button>
          </div>
        </div>

        {/* Separator Line */}
        <div className="divider" style={{ margin: '8px 0 16px 0' }}></div>
        
        {/* CONDITIONAL VIEW RENDERING */}
        {currentView === 'home' && (
          <>
            {/* Editing mode banner */}
            {editingOrderId && (
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                backgroundColor: 'rgba(30, 117, 255, 0.15)',
                border: '1px solid var(--border-color)',
                padding: '12px 16px',
                borderRadius: '12px',
                marginBottom: '16px',
                color: 'white',
                fontSize: '13px',
                fontWeight: '600'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: 'var(--accent-blue)', display: 'inline-block' }}></span>
                  <span>Editing active order <strong>#{editingOrderId}</strong> for <strong>Table {editingOriginalTableNo}</strong></span>
                </div>
                <button 
                  onClick={() => {
                    setCart([]);
                    setInputValues({});
                    setCustomerName('Customer Name');
                    setCustomerPhone('N/A');
                    setTableNo('N/A');
                    setEditingOrderId(null);
                    setEditingOriginalTableNo(null);
                    showToast('Editing cancelled');
                  }}
                  style={{
                    backgroundColor: 'rgba(255,255,255,0.05)',
                    border: '1px solid var(--border-color)',
                    padding: '4px 10px',
                    borderRadius: '6px',
                    color: 'white',
                    fontSize: '11px',
                    cursor: 'pointer',
                    fontWeight: 'bold'
                  }}
                >
                  Cancel Edit
                </button>
              </div>
            )}

            {/* Sub Header */}
            <div className="sub-header">
              <div className="sub-header-left">
                <button className="back-button" onClick={() => showToast('Navigated Back')}>
                  <ArrowLeft size={18} />
                </button>
                <h1 className="menu-title">Menu</h1>
              </div>
            </div>

            {/* Products Grid */}
            <div className="products-grid">
              {filteredProducts.map((product) => {
                const qty = getProductQuantity(product.id);
                const isFav = favourites.includes(product.id);
                return (
                  <div 
                    key={product.id} 
                    className="product-card"
                    onClick={() => handleProductClick(product)}
                  >
                    <div className="product-card-top">
                      <span className="product-name">{product.name}</span>
                      <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                        <button 
                          className={`fav-icon-btn ${isFav ? 'active' : ''}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleFavourite(product.id);
                          }}
                          title={isFav ? "Remove from Favourites" : "Add to Favourites"}
                        >
                          <Flame size={14} fill={isFav ? '#ff9f43' : 'none'} />
                        </button>
                        <span style={{
                          fontSize: '11px',
                          fontWeight: '700',
                          color: (product.stock ?? 10) < 5 ? '#ff4d4d' : 'var(--text-secondary)',
                          backgroundColor: (product.stock ?? 10) < 5 ? 'rgba(239, 68, 68, 0.15)' : 'rgba(255,255,255,0.03)',
                          border: `1px solid ${(product.stock ?? 10) < 5 ? '#ef4444' : 'var(--border-color)'}`,
                          padding: '4px 8px',
                          borderRadius: '8px',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '3px'
                        }}>
                          Stock: <strong style={{ color: (product.stock ?? 10) < 5 ? '#ff4d4d' : 'white' }}>{product.stock ?? 10}</strong>
                        </span>
                      </div>
                    </div>
                    
                    <div className="product-card-bottom">
                      <span className="product-price">₹{product.price}</span>
                      
                      <div className="quantity-control" onClick={(e) => e.stopPropagation()}>
                        <button 
                          className="qty-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDecrementProduct(product.id);
                          }}
                        >
                          <Minus size={14} />
                        </button>
                        <input 
                          type="text"
                          value={inputValues[product.id] !== undefined ? inputValues[product.id] : (qty === 0 ? "1" : qty.toString())}
                          onChange={(e) => {
                            const raw = e.target.value;
                            const unit = product.unit || 'count';
                            if (unit === 'count') {
                              if (!/^[0-9]*$/.test(raw)) return;
                            } else {
                              if (!/^[0-9.]*$/.test(raw)) return;
                            }
                            
                            setInputValues(prev => ({ ...prev, [product.id]: raw }));
                            
                            if (raw === "") {
                              setCart(prev => prev.filter(i => i.id !== product.id));
                              return;
                            }
                            
                            const val = parseFloat(raw);
                            if (!isNaN(val)) {
                              if (val < 0) return;
                              const maxStock = product.stock ?? 10;
                              if (val > maxStock) {
                                showToast(`Cannot exceed available stock (${maxStock})`);
                                return;
                              }
                              setCart(prev => {
                                const existing = prev.find(i => i.id === product.id);
                                if (existing) {
                                  return prev.map(i => i.id === product.id ? { ...i, quantity: val } : i);
                                } else {
                                  return [...prev, { ...product, quantity: val }];
                                }
                              });
                            }
                          }}
                          onBlur={() => {
                            setInputValues(prev => {
                              const next = { ...prev };
                              delete next[product.id];
                              return next;
                            });
                            const item = cart.find(i => i.id === product.id);
                            if (!item || item.quantity <= 0) {
                              setCart(prev => prev.filter(i => i.id !== product.id));
                            }
                          }}
                          style={{
                            width: '38px',
                            height: '24px',
                            backgroundColor: 'rgba(255, 255, 255, 0.08)',
                            border: '1px solid var(--border-color)',
                            borderRadius: '6px',
                            color: 'white',
                            textAlign: 'center',
                            fontSize: '13px',
                            fontWeight: 'bold',
                            outline: 'none',
                            padding: 0
                          }}
                        />
                        <button 
                          className="qty-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleProductClick(product);
                          }}
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
              {filteredProducts.length === 0 && (
                <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '40px 0', color: 'var(--text-secondary)' }}>
                  {menuCategories.filter(c => c.id !== 'favourites').length === 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
                      <span style={{ fontSize: '28px' }}>🛒</span>
                      <strong style={{ color: 'white' }}>Catalog is Empty</strong>
                      <span style={{ fontSize: '12px', maxWidth: '280px', margin: '0 auto', opacity: 0.8 }}>
                        Click the dome menu selector or manage buttons at the bottom to create your first category and products!
                      </span>
                    </div>
                  ) : activeCategory === 'favourites' ? (
                    'No favourites selected yet. Tap the 🔥 icon on product cards to add items here!'
                  ) : (
                    `No products found matching "${searchQuery}"`
                  )}
                </div>
              )}
            </div>
          </>
        )}

        {currentView === 'orders' && (
          /* PAST ORDERS & ANALYTICS DASHBOARD VIEW (70:30 SPLIT) */
          <div className="orders-layout-split">
            {/* Left Side (70%) */}
            <div className="orders-left-section">
              {/* Title & Filter Tabs */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <h1 className="menu-title" style={{ fontSize: '18px' }}>Order History</h1>
                
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <div className="calendar-picker-container">
                    <button className="calendar-toggle-btn" onClick={toggleCalendar}>
                      <Calendar size={14} />
                      <span>{datePickerText}</span>
                    </button>
                    {renderCalendarPopup()}
                  </div>
                  
                  <div style={{ display: 'flex', gap: '8px', backgroundColor: 'var(--bg-secondary)', border: '1px solid var(--border-color)', padding: '3px', borderRadius: '20px' }}>
                    {['7D', '2W', '4W', '3M', '1Y'].map(period => (
                      <button
                        key={period}
                        onClick={() => {
                          setActivePeriod(period);
                          setStartDate(null);
                          setEndDate(null);
                        }}
                        style={{
                          padding: '4px 12px',
                          borderRadius: '16px',
                          fontSize: '11px',
                          fontWeight: '600',
                          backgroundColor: (activePeriod === period && !startDate) ? '#ffffff' : 'transparent',
                          color: (activePeriod === period && !startDate) ? '#121212' : 'var(--text-secondary)'
                        }}
                      >
                        {period}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Account Overview Graph Container */}
              <div style={{ 
                backgroundColor: 'var(--bg-secondary)', 
                border: '1px solid var(--border-color)', 
                borderRadius: '16px', 
                padding: '16px', 
                marginBottom: '16px',
                display: 'flex',
                flexDirection: 'column',
                boxShadow: 'var(--card-shadow)'
              }}>
                {/* Graph Header details */}
                <div style={{ display: 'flex', justifySelf: 'space-between', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                  <div style={{ display: 'flex', gap: '16px' }}>
                    {/* Legend tabs */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', borderLeft: '3px solid var(--accent-blue)', paddingLeft: '8px' }}>
                      <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>No. of Orders</div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', borderLeft: '3px solid var(--accent-green)', paddingLeft: '8px' }}>
                      <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Total Bill</div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: 'var(--text-secondary)', backgroundColor: 'var(--bg-input)', padding: '4px 10px', borderRadius: '6px' }}>
                      <span>Daily</span>
                      <ChevronDown size={12} />
                    </div>
                  </div>
                </div>

                {/* The Graph */}
                <div style={{ width: '100%', height: 160 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={dynamicAnalyticsData} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                      <CartesianGrid stroke="#222" strokeDasharray="3 3" vertical={false} />
                      <XAxis 
                        dataKey="date" 
                        tickFormatter={formatXAxisDate} 
                        stroke="var(--text-secondary)" 
                        fontSize={9} 
                        dy={8}
                      />
                      <YAxis 
                        yAxisId="left"
                        stroke="var(--accent-blue)" 
                        fontSize={9} 
                        tickCount={5}
                        dx={-4}
                      />
                      <YAxis 
                        yAxisId="right"
                        orientation="right"
                        stroke="var(--accent-green)" 
                        fontSize={9} 
                        tickCount={5}
                        dx={4}
                        tickFormatter={val => `₹${val >= 1000 ? (val/1000) + 'K' : val}`}
                      />
                      <Tooltip content={<CustomTooltip />} />
                      <Line 
                        yAxisId="left"
                        type="monotone" 
                        dataKey="orders" 
                        stroke="var(--accent-blue)" 
                        strokeWidth={2} 
                        dot={false}
                        activeDot={{ r: 4 }}
                      />
                      <Line 
                        yAxisId="right"
                        type="monotone" 
                        dataKey="totalBill" 
                        stroke="var(--accent-green)" 
                        strokeWidth={2} 
                        dot={false}
                        activeDot={{ r: 4 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Header for Historical order list */}
              <div className="order-details-header" style={{ marginBottom: '8px', fontSize: '13px' }}>History Cards</div>

              {/* Redesigned Order Cards Grid */}
              <div style={{ flexGrow: 1, overflowY: 'auto', paddingRight: '4px', marginBottom: '10px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: '12px' }}>
                  {filteredOrders.map(order => (
                    <div 
                      key={order.id} 
                      onClick={() => {
                        setSelectedHistoryOrder(order);
                        setModalType('receipt');
                      }}
                      style={{
                        backgroundColor: 'var(--bg-secondary)',
                        border: '1px solid',
                        borderColor: selectedHistoryOrder?.id === order.id ? 'var(--accent-gold)' : 'var(--border-color)',
                        borderRadius: '12px',
                        padding: '12px',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        minHeight: '140px',
                        cursor: 'pointer',
                        boxShadow: selectedHistoryOrder?.id === order.id ? '0 4px 12px rgba(245, 166, 35, 0.15)' : 'none',
                        transition: 'all 0.2s ease',
                        position: 'relative'
                      }}
                    >
                      {/* Header: Date & Delete Button */}
                      <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center', marginBottom: '8px' }}>
                        <span style={{ fontSize: '10px', color: 'var(--text-secondary)', fontWeight: '600' }}>
                          {formatOrderCardDateTime(order.created_at).date} • {formatOrderCardDateTime(order.created_at).time}
                        </span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteOrder(order.id);
                          }}
                          style={{ color: 'var(--text-secondary)', opacity: 0.5, display: 'flex' }}
                          onMouseEnter={(e) => e.target.style.color = '#ef4444'}
                          onMouseLeave={(e) => e.target.style.color = 'var(--text-secondary)'}
                          title="Delete this order"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>

                      {/* Body: Nested items name & quantity */}
                      <div style={{ flexGrow: 1, display: 'flex', flexDirection: 'column', gap: '4px', marginBottom: '8px', overflowY: 'auto', maxHeight: '55px', paddingRight: '2px' }}>
                        {order.items && order.items.map((it, idx) => (
                          <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', lineHeight: '1.3' }}>
                            <span style={{ fontWeight: '600', color: 'var(--text-primary)' }}>{it.name}</span>
                            <span style={{ color: 'var(--text-secondary)' }}>Qty: {it.quantity}</span>
                          </div>
                        ))}
                        {(!order.items || order.items.length === 0) && (
                          <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>{order.items_count || 0} Items</div>
                        )}
                      </div>

                      {/* Footer: Payment method & Amount */}
                      <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center', borderTop: '1px solid var(--border-color)', paddingTop: '8px', marginTop: 'auto' }}>
                        <span style={{ fontSize: '10px', color: 'var(--accent-blue)', fontWeight: '600' }}>
                          Payment: {order.payment_method || 'Online'}
                        </span>
                        <span style={{ fontSize: '14px', fontWeight: '700', color: 'var(--text-primary)' }}>
                          ₹{Math.round(order.total)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
                {filteredOrders.length === 0 && (
                  <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--text-secondary)', fontSize: '12px' }}>
                    No orders found matching the filter.
                  </div>
                )}
              </div>
            </div>

            {/* Right Side (30%) - Most Seller Items based on purchased quantities */}
            {/* Right Side (30%) - POS Analytics Sidebar replacement */}
            <div className="orders-right-section" style={{ gap: '20px' }}>
              
              {/* SECTION 1: ORDER SUMMARY */}
              <div>
                <h3 style={{ fontSize: '13px', fontWeight: '800', color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '12px' }}>
                  Order Summary
                </h3>
                <div className="summary-grid">
                  
                  {/* Total Orders */}
                  <div className="summary-mini-card">
                    <span className="summary-card-label">Total Orders</span>
                    <div className="summary-card-val-row">
                      <span className="summary-card-val">{orderSummary.total}</span>
                      <span className="summary-trend up">↑ 12%</span>
                    </div>
                  </div>

                  {/* Completed Orders */}
                  <div className="summary-mini-card">
                    <span className="summary-card-label">Completed</span>
                    <div className="summary-card-val-row">
                      <span className="summary-card-val">{orderSummary.completed}</span>
                      <span className="summary-trend up">↑ 8%</span>
                    </div>
                  </div>

                  {/* Pending Orders */}
                  <div className="summary-mini-card">
                    <span className="summary-card-label">Pending</span>
                    <div className="summary-card-val-row">
                      <span className="summary-card-val">{orderSummary.pending}</span>
                      <span className="summary-trend down">↓ 4%</span>
                    </div>
                  </div>

                  {/* Cancelled Orders */}
                  <div className="summary-mini-card">
                    <span className="summary-card-label">Cancelled</span>
                    <div className="summary-card-val-row">
                      <span className="summary-card-val">{orderSummary.cancelled}</span>
                      <span className="summary-trend down">↓ 15%</span>
                    </div>
                  </div>

                  {/* Refunded Orders */}
                  <div className="summary-mini-card" style={{ gridColumn: 'span 2' }}>
                    <span className="summary-card-label">Refunded Orders</span>
                    <div className="summary-card-val-row">
                      <span className="summary-card-val">{orderSummary.refunded}</span>
                      <span className="summary-trend down">↓ 2%</span>
                    </div>
                  </div>

                </div>
              </div>

              <div className="divider-subtle"></div>

              {/* SECTION 2: PAYMENT BREAKDOWN */}
              <div>
                <h3 style={{ fontSize: '13px', fontWeight: '800', color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '12px' }}>
                  Payment Breakdown
                </h3>
                
                <div style={{ display: 'flex', gap: '16px', alignItems: 'center', marginBottom: '12px' }}>
                  {/* Conic-gradient Donut Chart */}
                  <div style={{
                    width: '80px',
                    height: '80px',
                    borderRadius: '50%',
                    background: `conic-gradient(
                      var(--accent-gold) 0% ${paymentBreakdown.cash.pct}%,
                      var(--accent-blue) ${paymentBreakdown.cash.pct}% ${paymentBreakdown.cash.pct + paymentBreakdown.upi.pct}%,
                      var(--accent-green) ${paymentBreakdown.cash.pct + paymentBreakdown.upi.pct}% ${paymentBreakdown.cash.pct + paymentBreakdown.upi.pct + paymentBreakdown.card.pct}%,
                      #9b2e7f ${paymentBreakdown.cash.pct + paymentBreakdown.upi.pct + paymentBreakdown.card.pct}% 100%
                    )`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                  }}>
                    <div style={{
                      width: '56px',
                      height: '56px',
                      borderRadius: '50%',
                      backgroundColor: 'var(--bg-secondary)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '9px',
                      fontWeight: '700',
                      color: 'var(--text-secondary)'
                    }}>
                      Pay Dist
                    </div>
                  </div>

                  {/* Payment Progress Rows */}
                  <div style={{ flexGrow: 1, display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    
                    {/* Cash */}
                    <div className="payment-progress-row">
                      <div className="payment-progress-info">
                        <span className="payment-progress-name" style={{ color: 'var(--accent-gold)' }}>Cash</span>
                        <span className="payment-progress-amt">₹{paymentBreakdown.cash.amount.toLocaleString()} ({paymentBreakdown.cash.pct}%)</span>
                      </div>
                      <div className="payment-progress-bar-bg">
                        <div className="payment-progress-bar-fill" style={{ width: `${paymentBreakdown.cash.pct}%`, backgroundColor: 'var(--accent-gold)' }}></div>
                      </div>
                    </div>

                    {/* UPI */}
                    <div className="payment-progress-row">
                      <div className="payment-progress-info">
                        <span className="payment-progress-name" style={{ color: 'var(--accent-blue)' }}>UPI</span>
                        <span className="payment-progress-amt">₹{paymentBreakdown.upi.amount.toLocaleString()} ({paymentBreakdown.upi.pct}%)</span>
                      </div>
                      <div className="payment-progress-bar-bg">
                        <div className="payment-progress-bar-fill" style={{ width: `${paymentBreakdown.upi.pct}%`, backgroundColor: 'var(--accent-blue)' }}></div>
                      </div>
                    </div>

                    {/* Card */}
                    <div className="payment-progress-row">
                      <div className="payment-progress-info">
                        <span className="payment-progress-name" style={{ color: 'var(--accent-green)' }}>Card</span>
                        <span className="payment-progress-amt">₹{paymentBreakdown.card.amount.toLocaleString()} ({paymentBreakdown.card.pct}%)</span>
                      </div>
                      <div className="payment-progress-bar-bg">
                        <div className="payment-progress-bar-fill" style={{ width: `${paymentBreakdown.card.pct}%`, backgroundColor: 'var(--accent-green)' }}></div>
                      </div>
                    </div>

                    {/* Wallet */}
                    <div className="payment-progress-row">
                      <div className="payment-progress-info">
                        <span className="payment-progress-name" style={{ color: '#9b2e7f' }}>Wallet</span>
                        <span className="payment-progress-amt">₹{paymentBreakdown.wallet.amount.toLocaleString()} ({paymentBreakdown.wallet.pct}%)</span>
                      </div>
                      <div className="payment-progress-bar-bg">
                        <div className="payment-progress-bar-fill" style={{ width: `${paymentBreakdown.wallet.pct}%`, backgroundColor: '#9b2e7f' }}></div>
                      </div>
                    </div>

                  </div>
                </div>

              </div>

              <div className="divider-subtle"></div>

              {/* SECTION 3: RECENT ACTIVITY FEED */}
              <div style={{ flexGrow: 1, display: 'flex', flexDirection: 'column' }}>
                <h3 style={{ fontSize: '13px', fontWeight: '800', color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '12px' }}>
                  Recent Activity Feed
                </h3>
                
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', overflowY: 'auto' }}>
                  {recentActivities.map(act => {
                    
                    // Select icon
                    let icon = <Check size={12} />;
                    let iconColor = 'var(--accent-green)';
                    let iconBg = 'rgba(16, 185, 129, 0.1)';
                    let badgeColor = 'rgba(16, 185, 129, 0.12)';

                    if (act.type === 'refund') {
                      icon = <RefreshCw size={12} />;
                      iconColor = '#ef4444';
                      iconBg = 'rgba(239, 68, 68, 0.1)';
                      badgeColor = 'rgba(239, 68, 68, 0.12)';
                    } else if (act.type === 'cancel') {
                      icon = <X size={12} />;
                      iconColor = '#ef4444';
                      iconBg = 'rgba(239, 68, 68, 0.1)';
                      badgeColor = 'rgba(239, 68, 68, 0.12)';
                    } else if (act.type === 'payment') {
                      icon = <CreditCard size={12} />;
                      iconColor = 'var(--accent-gold)';
                      iconBg = 'rgba(255, 204, 0, 0.1)';
                      badgeColor = 'rgba(255, 204, 0, 0.12)';
                    } else if (act.type === 'customer') {
                      icon = <User size={12} />;
                      iconColor = 'var(--accent-blue)';
                      iconBg = 'rgba(30, 117, 255, 0.1)';
                      badgeColor = 'rgba(30, 117, 255, 0.12)';
                    } else if (act.type === 'table') {
                      icon = <Grid size={12} />;
                      iconColor = 'var(--text-secondary)';
                      iconBg = 'rgba(255, 255, 255, 0.03)';
                      badgeColor = 'rgba(255, 255, 255, 0.05)';
                    }

                    return (
                      <div key={act.id} className="activity-row">
                        {/* Icon */}
                        <div 
                          className="activity-icon-container"
                          style={{
                            backgroundColor: iconBg,
                            color: iconColor
                          }}
                        >
                          {icon}
                        </div>
                        
                        {/* Title & Time */}
                        <div style={{ flexGrow: 1, textAlign: 'left', minWidth: 0 }}>
                          <div style={{ fontSize: '11px', fontWeight: '600', color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={act.title}>
                            {act.title}
                          </div>
                          <span style={{ fontSize: '9px', color: 'var(--text-secondary)' }}>{act.time}</span>
                        </div>

                        {/* Status Badge */}
                        <div 
                          className="activity-status-badge"
                          style={{
                            backgroundColor: badgeColor,
                            color: iconColor
                          }}
                        >
                          {act.statusText}
                        </div>

                      </div>
                    );
                  })}
                  
                  {recentActivities.length === 0 && (
                    <div style={{ textAlign: 'center', padding: '30px', color: 'var(--text-secondary)', fontSize: '12px' }}>
                      No recent POS events.
                    </div>
                  )}
                </div>
              </div>

            </div>
          </div>
        )}

        {currentView === 'tables' && (
          /* NEW TABLES SECTION VIEW */
          <div className="tables-container">
            {/* Tables Header */}
            <div className="tables-header">
              <h1 className="menu-title">Tables Layout</h1>
              <div className="tables-count-control">
                <span style={{ fontSize: '14px', fontWeight: '700', color: 'var(--text-primary)' }}>
                  Total Tables: {tables.length}
                </span>
                <button 
                  onClick={() => {
                    if (tables.length > 1) {
                      setTables(prev => prev.slice(0, -1));
                      showToast('Removed a table');
                    } else {
                      showToast('Must have at least 1 table');
                    }
                  }} 
                  className="tables-control-btn"
                  title="Remove Table"
                >
                  <Minus size={14} />
                </button>
                <button 
                  onClick={() => {
                    setTables(prev => {
                      const nextNum = prev.length + 1;
                      const defaultSeats = [4, 6, 6, 6, 3, 2, 3, 3, 6, 3, 6, 3, 6, 2, 3];
                      return [...prev, {
                        number: nextNum,
                        status: 'Available',
                        customerName: '',
                        seats: defaultSeats[(nextNum - 1) % defaultSeats.length]
                      }];
                    });
                    showToast('Added a new table');
                  }} 
                  className="tables-control-btn"
                  title="Add Table"
                >
                  <Plus size={14} />
                </button>
              </div>
            </div>

            {/* Tables Grid */}
            <div className="tables-grid">
              {tables.map(table => {
                const isBooked = table.status === 'Booked';
                
                // Get customer initials
                let initials = 'N/A';
                if (isBooked && table.customerName) {
                  initials = table.customerName.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase() || 'CN';
                }

                // Color palette for booked circles (blue, green, gold, teal, violet)
                const colors = ['#1e75ff', '#10b981', '#ffaa00', '#00b4d8', '#a239ca'];
                const circleBg = isBooked ? colors[(table.number - 1) % colors.length] : 'rgba(255,255,255,0.03)';
                const borderStyle = isBooked ? 'none' : '1px solid var(--border-color)';

                return (
                  <div 
                    key={table.number} 
                    className="table-card" 
                    style={{ position: 'relative' }}
                    onMouseEnter={() => { if (isBooked) setHoveredTableNo(table.number); }}
                    onMouseLeave={() => setHoveredTableNo(null)}
                  >
                    {/* Hover Overlay containing Order Items & Edit Button */}
                    {hoveredTableNo === table.number && isBooked && (
                      <div style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        backgroundColor: 'rgba(31, 34, 42, 0.98)',
                        borderRadius: '16px',
                        border: '1px solid var(--accent-blue)',
                        padding: '12px',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        zIndex: 10
                      }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', height: 'calc(100% - 32px)', overflowY: 'auto' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.1)', paddingBottom: '4px', marginBottom: '2px', alignItems: 'center' }}>
                            <span style={{ fontSize: '11px', fontWeight: 'bold', color: 'white' }}>Order Items</span>
                            <button 
                              className="table-status-badge booked"
                              onClick={(e) => {
                                e.stopPropagation();
                                setTables(prev => prev.map(t => {
                                  if (t.number === table.number) {
                                    return { ...t, status: 'Available', customerName: '', customerPhone: 'N/A', orderId: null, items: [] };
                                  }
                                  return t;
                                }));
                                showToast(`Table ${table.number} released`);
                                setHoveredTableNo(null);
                              }}
                              style={{ 
                                cursor: 'pointer', 
                                border: 'none', 
                                padding: '2px 6px',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '3px'
                              }}
                              title="Click to release table"
                            >
                              <Check size={10} />
                              <span>Booked</span>
                            </button>
                          </div>
                          
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'var(--accent-green)', fontWeight: '700', marginBottom: '6px' }}>
                            <span>Total (inc. Tax)</span>
                            <span>₹{Math.round((table.items || []).reduce((sum, item) => sum + item.price * item.quantity, 0) * 1.0525)}</span>
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            {(table.items || []).map((item, idx) => (
                              <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: 'rgba(255,255,255,0.7)' }}>
                                <span style={{ textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap', maxWidth: '110px' }}>{item.name}</span>
                                <span>x{item.quantity}</span>
                              </div>
                            ))}
                            {(!table.items || table.items.length === 0) && (
                              <span style={{ fontSize: '10px', color: 'rgba(255,255,255,0.5)', fontStyle: 'italic' }}>No items</span>
                            )}
                          </div>
                        </div>
                        <button 
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            // Set POS state to edit this order
                            setCart(table.items || []);
                            setInputValues({});
                            setCustomerName(table.customerName);
                            setCustomerPhone(table.customerPhone || 'N/A');
                            setTableNo(String(table.number));
                            setEditingOrderId(table.orderId);
                            setEditingOriginalTableNo(String(table.number));
                            setCurrentView('home');
                            showToast(`Editing Order for Table ${table.number}`);
                          }}
                          style={{
                            width: '100%',
                            padding: '6px',
                            borderRadius: '8px',
                            backgroundColor: 'var(--accent-blue)',
                            color: 'white',
                            border: 'none',
                            fontWeight: 'bold',
                            fontSize: '11px',
                            cursor: 'pointer',
                            textAlign: 'center'
                          }}
                        >
                          Edit Order
                        </button>
                      </div>
                    )}

                    <div className="table-card-header">
                      <span className="table-number-label">Table ➔ {table.number}</span>
                      
                      {isBooked ? (
                        <button 
                          className="table-status-badge booked"
                          onClick={() => {
                            // Click to checkout / release table
                            setTables(prev => prev.map(t => {
                              if (t.number === table.number) {
                                return { ...t, status: 'Available', customerName: '', customerPhone: 'N/A', orderId: null, items: [] };
                              }
                              return t;
                            }));
                            showToast(`Table ${table.number} released`);
                          }}
                          title="Click to release table"
                        >
                          <Check size={10} style={{ marginRight: '4px' }} />
                          <span>Booked</span>
                        </button>
                      ) : (
                        <span className="table-status-badge available">Available</span>
                      )}
                    </div>

                    <div className="table-card-body">
                      <div 
                        className="table-circle" 
                        style={{ 
                          backgroundColor: circleBg,
                          border: borderStyle,
                          color: isBooked ? '#ffffff' : 'var(--text-secondary)'
                        }}
                      >
                        {initials}
                      </div>
                    </div>

                    <div className="table-card-footer">
                      <span className="table-seats-label">Seats: {table.seats}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {currentView === 'payments' && (
          /* NEW PAYMENTS RECORD TABLE VIEW (Replaces Tables) */
          <div className="payments-container">
            {/* Payments Header */}
            <div className="payments-header">
              <h1 className="menu-title">Payments Section</h1>
              <button className="export-excel-btn" onClick={handleExportExcel}>
                <Download size={16} />
                <span>Export Excel</span>
              </button>
            </div>
            
            {/* Date range picker filtering */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                <div className="calendar-picker-container">
                  <button className="calendar-toggle-btn" onClick={toggleCalendar}>
                    <Calendar size={14} />
                    <span>{datePickerText}</span>
                  </button>
                  {renderCalendarPopup()}
                </div>
                
                <div style={{ display: 'flex', gap: '8px', backgroundColor: 'var(--bg-secondary)', border: '1px solid var(--border-color)', padding: '3px', borderRadius: '20px' }}>
                  {['7D', '2W', '4W', '3M', '1Y'].map(period => (
                    <button
                      key={period}
                      onClick={() => {
                        setActivePeriod(period);
                        setStartDate(null);
                        setEndDate(null);
                      }}
                      style={{
                        padding: '4px 12px',
                        borderRadius: '16px',
                        fontSize: '11px',
                        fontWeight: '600',
                        backgroundColor: (activePeriod === period && !startDate) ? '#ffffff' : 'transparent',
                        color: (activePeriod === period && !startDate) ? '#121212' : 'var(--text-secondary)'
                      }}
                    >
                      {period}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Payments Table */}
            <div className="payments-table-wrapper">
              <table className="payments-table">
                <thead>
                  <tr>
                    <th>Date & Time</th>
                    <th>Name</th>
                    <th>Number</th>
                    <th>Amount</th>
                    <th>Payment Method</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPayments.map(p => {
                    const dt = formatOrderCardDateTime(p.created_at);
                    return (
                      <tr key={p.id}>
                        <td>{dt.date} • {dt.time}</td>
                        <td>{p.customer_name}</td>
                        <td>{p.customer_phone || 'N/A'}</td>
                        <td style={{ fontWeight: '700' }}>₹{Math.round(p.total)}</td>
                        <td style={{ fontWeight: '600', color: p.payment_method === 'Cash' ? 'var(--accent-gold)' : p.payment_method === 'Online' ? 'var(--accent-blue)' : 'var(--accent-green)' }}>
                          {p.payment_method}
                        </td>
                      </tr>
                    );
                  })}
                  {filteredPayments.length === 0 && (
                    <tr>
                      <td colSpan="5" style={{ textAlign: 'center', padding: '30px', color: 'var(--text-secondary)' }}>
                        No payment records found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {currentView === 'admin' && (
          /* NEW ADMIN PANEL VIEW MATCHING mockup SCREENSHOT */
          <div className="admin-container" style={{ display: 'flex', flexDirection: 'column', height: 'calc(100% - 64px)', overflow: 'hidden' }}>
            {/* Admin Header Title */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', marginTop: '4px' }}>
              <div style={{ textAlign: 'left' }}>
                <h1 className="menu-title" style={{ fontSize: '20px', marginBottom: '2px', fontWeight: '800' }}>Good Morning, Amrit</h1>
                <p style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Give your best services for customers 😉</p>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '20px', fontWeight: '800', color: 'var(--text-primary)' }}>
                  {currentTime ? (currentTime.split(' at ')[1] || currentTime.split(', ')[2] || '20:40:52') : '20:40:52'}
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                  {currentTime ? (currentTime.split(' at ')[0] || 'June 12, 2026') : 'June 12, 2026'}
                </div>
              </div>
            </div>

            {/* Admin Dashboard Body (70:30 split) */}
            <div style={{ display: 'grid', gridTemplateColumns: '7fr 3fr', gap: '20px', flexGrow: 1, overflow: 'hidden', paddingBottom: '10px' }}>
              
              {/* Left Column (70%) */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', overflowY: 'auto', paddingRight: '4px' }}>
                
                {/* Stats cards */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                  
                  {/* Total Earnings Card */}
                  <div className="admin-card">
                    <div style={{ textAlign: 'left' }}>
                      <span style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: '600' }}>Total Earnings</span>
                      <h2 style={{ fontSize: '28px', fontWeight: '800', margin: '8px 0 4px 0', color: 'var(--text-primary)' }}>
                        ₹{ordersLog.reduce((sum, o) => sum + o.total, 0) || '512'}
                      </h2>
                      <span style={{ fontSize: '11px', color: 'var(--accent-green)', fontWeight: '600' }}>1.6% than yesterday</span>
                    </div>
                    <div style={{
                      width: '48px',
                      height: '48px',
                      borderRadius: '12px',
                      backgroundColor: 'rgba(16, 185, 129, 0.15)',
                      color: 'var(--accent-green)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}>
                      <span style={{ fontSize: '22px', fontWeight: 'bold' }}>₹</span>
                    </div>
                  </div>

                  {/* In Progress Card */}
                  <div className="admin-card">
                    <div style={{ textAlign: 'left' }}>
                      <span style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: '600' }}>In Progress</span>
                      <h2 style={{ fontSize: '28px', fontWeight: '800', margin: '8px 0 4px 0', color: 'var(--text-primary)' }}>
                        {cart.length > 0 ? cart.length : '16'}
                      </h2>
                      <span style={{ fontSize: '11px', color: 'var(--accent-gold)', fontWeight: '600' }}>3.6% than yesterday</span>
                    </div>
                    <div style={{
                      width: '48px',
                      height: '48px',
                      borderRadius: '12px',
                      backgroundColor: 'rgba(255, 204, 0, 0.15)',
                      color: 'var(--accent-gold)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}>
                      <span style={{ fontSize: '20px' }}>⏳</span>
                    </div>
                  </div>

                </div>

                {/* Recent Orders Section (Empty state as requested) */}
                <div className="admin-section-card" style={{ flexGrow: 1, minHeight: '260px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                    <h3 style={{ fontSize: '14px', fontWeight: '800', color: 'var(--text-primary)' }}>Recent Orders</h3>
                    <span style={{ fontSize: '11px', color: 'var(--accent-blue)', fontWeight: '600' }}>View all</span>
                  </div>
                  
                  {/* Search recent orders input */}
                  <div className="search-bar" style={{ width: '100%', marginBottom: '16px', backgroundColor: 'var(--bg-primary)' }}>
                    <Search size={14} color="var(--text-secondary)" />
                    <input type="text" placeholder="Search recent orders" disabled style={{ fontSize: '12px', color: 'var(--text-secondary)' }} />
                  </div>

                  {/* Empty Recent Orders Display */}
                  <div style={{
                    flexGrow: 1,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--text-secondary)',
                    fontSize: '12px',
                    border: '1px dashed var(--border-color)',
                    borderRadius: '12px',
                    backgroundColor: 'rgba(255,255,255,0.01)'
                  }}>
                    No recent orders.
                  </div>
                </div>

              </div>

              {/* Right Column (30%) - Popular Dishes (Empty state as requested) */}
              <div className="admin-section-card" style={{ height: '100%' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                  <h3 style={{ fontSize: '14px', fontWeight: '800', color: 'var(--text-primary)' }}>Popular Dishes</h3>
                  <span style={{ fontSize: '11px', color: 'var(--accent-blue)', fontWeight: '600' }}>View all</span>
                </div>

                {/* Empty Popular Dishes Display */}
                <div style={{
                  flexGrow: 1,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--text-secondary)',
                  fontSize: '12px',
                  border: '1px dashed var(--border-color)',
                  borderRadius: '12px',
                  backgroundColor: 'rgba(255,255,255,0.01)'
                }}>
                  No popular dishes.
                </div>
              </div>

            </div>
          </div>
        )}

        {/* Bottom Navigation Bar */}
        <div className="bottom-nav">
          <button 
            className={`nav-item ${currentView === 'home' ? 'active' : ''}`}
            onClick={() => {
              setCurrentView('home');
              setSearchQuery('');
            }}
          >
            <HomeIcon size={20} />
            <span>Home</span>
          </button>
          
          <button 
            className={`nav-item ${currentView === 'orders' ? 'active' : ''}`}
            onClick={() => {
              setCurrentView('orders');
              setSearchQuery('');
              fetchOrders();
            }}
          >
            <ClipboardList size={20} />
            <span>Orders</span>
          </button>

          <div className="nav-dome-btn-container">
            <button className="nav-dome-btn" onClick={() => showToast('Floating Dome Menu Clicked')}>
              <DomeIcon />
            </button>
          </div>


          
          <button 
            className={`nav-item ${currentView === 'payments' ? 'active' : ''}`}
            onClick={() => {
              setCurrentView('payments');
              setSearchQuery('');
              fetchOrders();
            }}
          >
            <CreditCard size={20} />
            <span>Payments</span>
          </button>
        </div>
      </div>

      {/* RIGHT COLUMN */}
      {currentView === 'home' && (
        <div className="dashboard-section">
          {/* CURRENT ACTIVE CART DETAILS (Editable) */}
          {isEditingCustomer ? (
            <form onSubmit={saveCustomerInfo} style={{ display: 'flex', gap: '6px', alignItems: 'center', width: '100%', marginBottom: '12px' }}>
              <input 
                type="text" 
                value={tempCustomer} 
                onChange={(e) => setTempCustomer(e.target.value)}
                placeholder="Cust Name"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '8px',
                  padding: '6px 8px',
                  fontSize: '12px',
                  flex: 1,
                  minWidth: '70px'
                }}
                autoFocus
              />
              <input 
                type="text" 
                value={tempPhone} 
                onChange={(e) => setTempPhone(e.target.value)}
                placeholder="Phone No"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '8px',
                  padding: '6px 8px',
                  fontSize: '12px',
                  width: '90px'
                }}
              />

              <button type="submit" className="place-order-btn" style={{ padding: '6px 8px', borderRadius: '8px', fontSize: '11px', width: 'auto' }}>
                Save
              </button>
            </form>
          ) : (
            <div className="customer-card" onClick={startEditingCustomer} style={{ cursor: 'pointer' }} title="Click to edit customer name or phone">
              <div className="customer-info-left">
                <span className="customer-title">{customerName}</span>
                <span className="customer-order-no">Walk-in Customer {customerPhone && customerPhone !== 'N/A' ? `• ${customerPhone}` : ''}</span>
                <span className="customer-time">{currentTime.replace(/:\d{2}\s/, ' ')}</span>
              </div>
              <div className="customer-initials">
                {customerName.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase() || 'CN'}
              </div>
            </div>
          )}

          <div className="divider"></div>

          <div className="order-details-header">Order Details</div>

          {/* Scrollable Order List */}
          <div className="order-list">
            {cart.map((item) => (
              <div key={item.id} className="order-item-card">
                <div className="order-item-top">
                  <span className="order-item-name">{item.name}</span>
                  <span className="order-item-qty">x{item.quantity}</span>
                </div>
                <div className="order-item-bottom">
                  <div className="order-item-actions">
                    <button 
                      className="action-icon-btn delete" 
                      onClick={() => handleRemoveItem(item.id, item.name)}
                      title="Remove item"
                    >
                      <Trash2 size={16} />
                    </button>
                    <button 
                      className="action-icon-btn" 
                      onClick={() => {
                        const note = prompt(`Enter custom preparation note for ${item.name}:`);
                        if (note) showToast(`Note added: "${note}"`);
                      }}
                      title="Add notes"
                    >
                      <FilePlus size={16} />
                    </button>
                  </div>
                  <span className="order-item-price">₹{item.price * item.quantity}</span>
                </div>
              </div>
            ))}

            {cart.length === 0 && (
              <div className="empty-cart-state">
                <ShoppingCart size={40} strokeWidth={1.5} />
                <span>Cart is empty. Click products to add items.</span>
              </div>
            )}
          </div>

          {/* Summary Footer */}
          <div className="dashboard-summary">
            <div className="summary-row">
              <span>Items({totalItemsCount})</span>
              <span>₹{subtotal}</span>
            </div>
            <div className="summary-row">
              <span>Tax(5.25%)</span>
              <span>₹{taxAmount}</span>
            </div>
            {appliedCoupon && (
              <div className="summary-row" style={{ color: 'var(--accent-green)', fontWeight: '600' }}>
                <span>Discount ({appliedCoupon})</span>
                <span>-₹{discountAmount}</span>
              </div>
            )}
            <div className="summary-row total">
              <span>Total</span>
              <span>₹{totalAmount}</span>
            </div>

            {/* Coupon Section */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', margin: '4px 0' }}>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input 
                  type="text" 
                  placeholder="Enter Coupon Code" 
                  value={couponInput}
                  onChange={(e) => {
                    setCouponInput(e.target.value.toUpperCase());
                    setCouponError('');
                  }}
                  style={{
                    backgroundColor: 'var(--bg-secondary)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '8px',
                    padding: '8px 12px',
                    fontSize: '12px',
                    color: 'var(--text-primary)',
                    flex: 1
                  }}
                />
                {appliedCoupon ? (
                  <button 
                    onClick={handleRemoveCoupon}
                    className="place-order-btn"
                    style={{ width: 'auto', padding: '8px 14px', borderRadius: '8px', fontSize: '11px', backgroundColor: '#ef4444', color: '#ffffff', boxShadow: 'none' }}
                  >
                    Clear
                  </button>
                ) : (
                  <button 
                    onClick={handleApplyCoupon}
                    className="place-order-btn"
                    style={{ width: 'auto', padding: '8px 14px', borderRadius: '8px', fontSize: '11px' }}
                  >
                    Apply
                  </button>
                )}
              </div>
              <span style={{ fontSize: '9px', color: 'var(--text-secondary)', paddingLeft: '4px' }}>
                Try: SAVE10 (10% off), WELCOME (15% off), FREE50 (₹50 off)
              </span>
              {couponError && (
                <span style={{ fontSize: '10px', color: '#ef4444', paddingLeft: '4px', fontWeight: '500' }}>{couponError}</span>
              )}
            </div>

            {/* Payment Method Toggle */}
            <div className="payment-toggle" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
              <button 
                className={`payment-btn ${paymentMethod === 'Cash' ? 'active' : ''}`}
                onClick={() => setPaymentMethod('Cash')}
              >
                Cash
              </button>
              <button 
                className={`payment-btn ${paymentMethod === 'Online' ? 'active' : ''}`}
                onClick={() => setPaymentMethod('Online')}
              >
                Online
              </button>
              <button 
                className={`payment-btn ${paymentMethod === 'Card' ? 'active' : ''}`}
                onClick={() => setPaymentMethod('Card')}
              >
                Card
              </button>
            </div>

            {/* Place & Print Action Buttons */}
            <div className="action-buttons">
              <button className="print-receipt-btn" onClick={handlePrintReceipt}>
                Print Receipt
              </button>
              <button className="place-order-btn" onClick={handlePlaceOrder}>
                Place Order
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODALS */}
      {modalType && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-success-icon">
              {modalType === 'order_placed' ? '✓' : '📄'}
            </div>

            {modalType === 'order_placed' ? (
              <>
                <h2 className="modal-title">Order Placed!</h2>
                <div className="modal-body">
                  Order <strong>#{orderId}</strong> for <strong>{customerName}</strong> has been successfully saved to SQLite.
                </div>
                <div className="modal-receipt-details">
                  <div>Date: {currentTime.split(' at ')[0]}</div>
                  <div>Payment: {paymentMethod}</div>
                  <div>Items: {totalItemsCount}</div>
                  <div>Total Paid: ₹{totalAmount}</div>
                </div>
                <button 
                  className="modal-close-btn" 
                  onClick={() => handleCloseModal(true)}
                  style={{ backgroundColor: 'var(--accent-green)', color: 'white' }}
                >
                  Start New Order
                </button>
              </>
            ) : (
              <>
                <h2 className="modal-title">Receipt Preview</h2>
                <div className="modal-body">
                  POS Invoice for Order <strong>#{currentView === 'home' ? orderId : selectedHistoryOrder?.id}</strong>
                </div>
                <div className="modal-receipt-details" style={{ fontSize: '11px' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', marginBottom: '14px', borderBottom: '1px dashed #2c2f3d', paddingBottom: '12px' }}>
                    {restaurantLogo ? (
                      <img src={restaurantLogo} alt="Logo" style={{ width: '48px', height: '48px', borderRadius: '8px', objectFit: 'cover', border: '1px solid var(--border-color)' }} />
                    ) : (
                      <div style={{ width: '40px', height: '40px', borderRadius: '50%', backgroundColor: 'rgba(255,255,255,0.05)', display: 'inline-flex', justifyContent: 'center', alignItems: 'center', border: '1px solid var(--border-color)' }}>
                        <ShoppingCart size={20} color="white" />
                      </div>
                    )}
                    <div style={{ fontWeight: '800', fontSize: '16px', color: 'white', letterSpacing: '1px', textTransform: 'uppercase', textAlign: 'center' }}>
                      {restaurantName}
                    </div>
                    {restaurantAddress && (
                      <div style={{ fontSize: '10px', color: 'var(--text-secondary)', textAlign: 'center', marginTop: '-4px' }}>
                        {restaurantAddress}
                      </div>
                    )}
                    <div style={{ fontSize: '10px', color: 'var(--text-secondary)' }}>INVOICE / BILL RECEIPT</div>
                  </div>
                  
                  {currentView === 'home' ? (
                    <>
                      <div>GROCERY SALE</div>
                      <div>CUST: {customerName.toUpperCase()}</div>
                      <div>DATE: {currentTime}</div>
                      <div style={{ borderBottom: '1px dashed #2c2f3d', margin: '6px 0' }}></div>
                      
                      {cart.map(item => (
                        <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span>{item.name} x{item.quantity}</span>
                          <span>₹{item.price * item.quantity}</span>
                        </div>
                      ))}

                      <div style={{ borderBottom: '1px dashed #2c2f3d', margin: '6px 0' }}></div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>SUBTOTAL:</span>
                        <span>₹{subtotal}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>TAX (5.25%):</span>
                        <span>₹{taxAmount}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 'bold', color: 'white' }}>
                        <span>TOTAL:</span>
                        <span>₹{totalAmount}</span>
                      </div>
                      <div style={{ borderBottom: '1px dashed #2c2f3d', margin: '6px 0' }}></div>
                      <div style={{ textAlign: 'center', color: 'white', marginTop: '6px' }}>PAID VIA {paymentMethod.toUpperCase()}</div>
                    </>
                  ) : (
                    <>
                      <div>GROCERY SALE</div>
                      <div>CUST: {selectedHistoryOrder.customer_name.toUpperCase()}</div>
                      <div>DATE: {formatHistoryCardDate(selectedHistoryOrder.created_at)}</div>
                      <div style={{ borderBottom: '1px dashed #2c2f3d', margin: '6px 0' }}></div>
                      
                      {selectedHistoryOrder.items && selectedHistoryOrder.items.map((item, idx) => (
                        <div key={idx} style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span>{item.name} x{item.quantity}</span>
                          <span>₹{item.price * item.quantity}</span>
                        </div>
                      ))}
                      
                      <div style={{ borderBottom: '1px dashed #2c2f3d', margin: '6px 0' }}></div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>Total Items count:</span>
                        <span>{selectedHistoryOrder.items_count || (selectedHistoryOrder.items ? selectedHistoryOrder.items.reduce((sum, i) => sum + i.quantity, 0) : 0)} items</span>
                      </div>
                      
                      <div style={{ borderBottom: '1px dashed #2c2f3d', margin: '6px 0' }}></div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>SUBTOTAL:</span>
                        <span>₹{Math.round(selectedHistoryOrder.subtotal)}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>TAX (5.25%):</span>
                        <span>₹{Math.round(selectedHistoryOrder.tax)}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 'bold', color: 'white' }}>
                        <span>TOTAL:</span>
                        <span>₹{Math.round(selectedHistoryOrder.total)}</span>
                      </div>
                      <div style={{ borderBottom: '1px dashed #2c2f3d', margin: '6px 0' }}></div>
                      <div style={{ textAlign: 'center', color: 'white', marginTop: '6px' }}>PAID VIA {selectedHistoryOrder.payment_method.toUpperCase()}</div>
                    </>
                  )}
                  <div style={{ textAlign: 'center', marginTop: '6px' }}>THANK YOU FOR YOUR VISIT!</div>
                </div>
                
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', width: '100%' }}>
                  <div style={{ display: 'flex', gap: '10px', width: '100%' }}>
                    <button 
                      className="modal-close-btn" 
                      onClick={() => {
                        showToast('Receipt sent to printer!');
                        handleCloseModal(false);
                      }}
                      style={{ backgroundColor: 'var(--accent-blue)', color: 'white', flex: 1 }}
                    >
                      Print
                    </button>
                    <button 
                      className="modal-close-btn" 
                      onClick={() => handleCloseModal(false)}
                      style={{ flex: 1 }}
                    >
                      Close
                    </button>
                  </div>

                  {/* Cancel / Refund Buttons for Historical Orders */}
                  {currentView !== 'home' && selectedHistoryOrder && (
                    <div style={{ display: 'flex', gap: '10px', width: '100%' }}>
                      {selectedHistoryOrder.status !== 'Cancelled' && selectedHistoryOrder.status !== 'Refunded' && (
                        <button 
                          onClick={async () => {
                            if (confirm('Are you sure you want to cancel this order?')) {
                              await handleUpdateOrderStatus(selectedHistoryOrder.id, 'Cancelled');
                            }
                          }}
                          style={{ 
                            backgroundColor: '#ef4444', 
                            color: 'white', 
                            flex: 1,
                            padding: '10px',
                            borderRadius: '10px',
                            fontWeight: '600',
                            fontSize: '13px',
                            cursor: 'pointer',
                            border: 'none'
                          }}
                        >
                          Cancel Order
                        </button>
                      )}
                      {selectedHistoryOrder.status === 'Completed' && (
                        <button 
                          onClick={async () => {
                            if (confirm('Are you sure you want to refund this order?')) {
                              await handleUpdateOrderStatus(selectedHistoryOrder.id, 'Refunded');
                            }
                          }}
                          style={{ 
                            backgroundColor: '#ffaa00', 
                            color: 'white', 
                            flex: 1,
                            padding: '10px',
                            borderRadius: '10px',
                            fontWeight: '600',
                            fontSize: '13px',
                            cursor: 'pointer',
                            border: 'none'
                          }}
                        >
                          Refund Order
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* RESTRO IDENTITY MODAL */}
      {showRestroSettingsModal && (
        <div className="modal-overlay" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 3000 }}>
          <div className="modal-content" style={{ width: '400px', padding: '24px', backgroundColor: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '16px', alignItems: 'stretch', textAlign: 'left' }}>
            <h2 className="modal-title" style={{ fontSize: '20px', fontWeight: '700', marginBottom: '16px', color: 'white', textAlign: 'center' }}>Restaurant Identity</h2>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '100%' }}>
              <div>
                <label style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>Restaurant Name</label>
                <input 
                  type="text" 
                  value={tempRestroName}
                  onChange={(e) => setTempRestroName(e.target.value)}
                  placeholder="Enter restaurant name"
                  style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-primary)', color: 'white', outline: 'none', fontSize: '14px', transition: 'border-color 0.2s' }}
                  onFocus={(e) => e.target.style.borderColor = 'var(--accent-blue)'}
                  onBlur={(e) => e.target.style.borderColor = 'var(--border-color)'}
                />
              </div>
              
              <div>
                <label style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>Address</label>
                <input 
                  type="text" 
                  value={tempRestroAddress}
                  onChange={(e) => setTempRestroAddress(e.target.value)}
                  placeholder="Enter restaurant address"
                  style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-primary)', color: 'white', outline: 'none', fontSize: '14px', transition: 'border-color 0.2s' }}
                  onFocus={(e) => e.target.style.borderColor = 'var(--accent-blue)'}
                  onBlur={(e) => e.target.style.borderColor = 'var(--border-color)'}
                />
              </div>

              <div>
                <label style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>Restaurant Logo</label>
                <div style={{
                  border: '2px dashed var(--border-color)',
                  borderRadius: '10px',
                  padding: '20px',
                  textAlign: 'center',
                  cursor: 'pointer',
                  backgroundColor: 'rgba(255, 255, 255, 0.02)',
                  transition: 'border-color 0.2s, background-color 0.2s',
                  position: 'relative'
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const file = e.dataTransfer.files[0];
                  if (file && file.type.startsWith('image/')) {
                    const reader = new FileReader();
                    reader.onloadend = () => {
                      setTempRestroLogo(reader.result);
                    };
                    reader.readAsDataURL(file);
                  }
                }}
                >
                  <input 
                    type="file" 
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files[0];
                      if (file) {
                        const reader = new FileReader();
                        reader.onloadend = () => {
                          setTempRestroLogo(reader.result);
                        };
                        reader.readAsDataURL(file);
                      }
                    }}
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      height: '100%',
                      opacity: 0,
                      cursor: 'pointer'
                    }}
                  />
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                    <Plus size={24} color="var(--text-secondary)" />
                    <span style={{ fontSize: '13px', color: 'var(--text-secondary)', fontWeight: '500' }}>Click or drag image to upload logo</span>
                  </div>
                </div>
                {tempRestroLogo && (
                  <div style={{ marginTop: '12px', display: 'flex', alignItems: 'center', gap: '12px', backgroundColor: 'var(--bg-primary)', padding: '10px', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
                    <img src={tempRestroLogo} alt="Logo preview" style={{ width: '48px', height: '48px', borderRadius: '8px', objectFit: 'cover', border: '1px solid var(--border-color)' }} />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: '12px', fontWeight: '600', color: 'white' }}>Selected Logo Preview</div>
                      <div style={{ fontSize: '10px', color: 'var(--text-secondary)' }}>Ready to update</div>
                    </div>
                    <button 
                      type="button" 
                      onClick={() => setTempRestroLogo('')} 
                      style={{ fontSize: '12px', color: '#ef4444', border: 'none', background: 'none', cursor: 'pointer', fontWeight: '600', padding: '4px' }}
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>
            </div>
            
            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', width: '100%', marginTop: '24px' }}>
              <button 
                type="button"
                onClick={() => setShowRestroSettingsModal(false)}
                style={{ 
                  backgroundColor: 'rgba(255,255,255,0.05)', 
                  border: '1px solid var(--border-color)',
                  flex: 1, 
                  padding: '10px', 
                  borderRadius: '10px', 
                  color: 'white', 
                  cursor: 'pointer',
                  fontWeight: '600',
                  fontSize: '13px',
                  transition: 'background-color 0.2s'
                }}
                onMouseEnter={(e) => e.target.style.backgroundColor = 'var(--border-color)'}
                onMouseLeave={(e) => e.target.style.backgroundColor = 'rgba(255,255,255,0.05)'}
              >
                Cancel
              </button>
              <button 
                type="button"
                onClick={() => {
                  setRestaurantName(tempRestroName);
                  localStorage.setItem('grocery_name', tempRestroName);
                  setRestaurantLogo(tempRestroLogo);
                  localStorage.setItem('grocery_logo', tempRestroLogo);
                  setRestaurantAddress(tempRestroAddress);
                  localStorage.setItem('grocery_address', tempRestroAddress);
                  setShowRestroSettingsModal(false);
                  showToast('Restaurant identity updated!');
                }}
                style={{ 
                  backgroundColor: 'var(--accent-green)', 
                  border: 'none',
                  flex: 1, 
                  padding: '10px', 
                  borderRadius: '10px', 
                  color: 'white', 
                  cursor: 'pointer',
                  fontWeight: '600',
                  fontSize: '13px',
                  transition: 'opacity 0.2s'
                }}
                onMouseEnter={(e) => e.target.style.opacity = '0.9'}
                onMouseLeave={(e) => e.target.style.opacity = '1'}
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MENU MANAGEMENT (+/-) MODAL */}
      {showMenuEditorModal && (
        <div className="modal-overlay" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 3000 }}>
          <div className="modal-content" style={{ width: '400px', padding: '24px', backgroundColor: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '16px', alignItems: 'stretch', textAlign: 'left' }}>
            <h2 className="modal-title" style={{ fontSize: '20px', fontWeight: '700', marginBottom: '16px', color: 'white', textAlign: 'center' }}>Menu Management</h2>
            
            {/* Action Selector: + (Add) vs - (Remove) */}
            <div style={{ display: 'flex', gap: '10px', width: '100%', marginBottom: '16px' }}>
              <button 
                type="button"
                onClick={() => setEditorAction('add')}
                style={{
                  flex: 1,
                  padding: '10px',
                  borderRadius: '10px',
                  border: '1px solid var(--border-color)',
                  backgroundColor: editorAction === 'add' ? 'var(--accent-green)' : 'rgba(255,255,255,0.02)',
                  color: 'white',
                  fontWeight: '700',
                  fontSize: '14px',
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px'
                }}
              >
                <Plus size={16} /> Add Items
              </button>
              <button 
                type="button"
                onClick={() => setEditorAction('remove')}
                style={{
                  flex: 1,
                  padding: '10px',
                  borderRadius: '10px',
                  border: '1px solid var(--border-color)',
                  backgroundColor: editorAction === 'remove' ? '#ef4444' : 'rgba(255,255,255,0.02)',
                  color: 'white',
                  fontWeight: '700',
                  fontSize: '14px',
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px'
                }}
              >
                <Minus size={16} /> Remove Items
              </button>
            </div>

            {/* Target Selector: Category vs Product */}
            <div style={{ display: 'flex', gap: '10px', width: '100%', marginBottom: '20px' }}>
              <button 
                type="button"
                onClick={() => setEditorTarget('category')}
                style={{
                  flex: 1,
                  padding: '10px',
                  borderRadius: '10px',
                  border: '1px solid var(--border-color)',
                  backgroundColor: editorTarget === 'category' ? 'var(--accent-blue)' : 'rgba(255,255,255,0.02)',
                  color: 'white',
                  fontWeight: '600',
                  fontSize: '13px',
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
              >
                Category
              </button>
              <button 
                type="button"
                onClick={() => setEditorTarget('product')}
                style={{
                  flex: 1,
                  padding: '10px',
                  borderRadius: '10px',
                  border: '1px solid var(--border-color)',
                  backgroundColor: editorTarget === 'product' ? 'var(--accent-blue)' : 'rgba(255,255,255,0.02)',
                  color: 'white',
                  fontWeight: '600',
                  fontSize: '13px',
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
              >
                Product
              </button>
            </div>

            {/* Form Fields Section */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginBottom: '20px', width: '100%' }}>
              
              {/* CASE 1: ADD CATEGORY */}
              {editorAction === 'add' && editorTarget === 'category' && (
                <>
                  <div>
                    <label style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>Category Name</label>
                    <input 
                      type="text" 
                      value={newCatName} 
                      onChange={(e) => setNewCatName(e.target.value)}
                      placeholder="e.g. Snacks, Mains"
                      style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-primary)', color: 'white', outline: 'none', fontSize: '14px' }}
                    />
                  </div>
                  <div style={{ display: 'flex', gap: '10px' }}>
                    <div style={{ flex: 1 }}>
                      <label style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>Emoji</label>
                      <input 
                        type="text" 
                        value={newCatEmoji} 
                        onChange={(e) => setNewCatEmoji(e.target.value)}
                        placeholder="🔥"
                        style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-primary)', color: 'white', outline: 'none', fontSize: '14px', textAlign: 'center' }}
                      />
                    </div>
                    <div style={{ flex: 2 }}>
                      <label style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>Theme Color</label>
                      <select 
                        value={newCatColor} 
                        onChange={(e) => setNewCatColor(e.target.value)}
                        style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-primary)', color: 'white', outline: 'none', fontSize: '14px' }}
                      >
                        <option value="#FF9F43">Orange Gold</option>
                        <option value="#E05B49">Red Orange</option>
                        <option value="#5C55C4">Indigo Blue</option>
                        <option value="#9B2E7F">Purple Pink</option>
                        <option value="#7D6633">Brown Mustard</option>
                        <option value="#E69138">Yellow Sun</option>
                        <option value="#276A3D">Forest Green</option>
                        <option value="#D2614B">Cinnabar Red</option>
                        <option value="#3B4AB0">Ocean Blue</option>
                      </select>
                    </div>
                  </div>
                </>
              )}

              {/* CASE 2: ADD PRODUCT */}
              {editorAction === 'add' && editorTarget === 'product' && (
                <>
                  <div>
                    <label style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>Select Category</label>
                    <select 
                      value={newProdCategoryId} 
                      onChange={(e) => setNewProdCategoryId(e.target.value)}
                      style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-primary)', color: 'white', outline: 'none', fontSize: '14px' }}
                    >
                      {menuCategories.filter(c => c.id !== 'favourites').map(cat => (
                        <option key={cat.id} value={cat.id}>{cat.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>Product Name</label>
                    <input 
                      type="text" 
                      value={newProdName} 
                      onChange={(e) => setNewProdName(e.target.value)}
                      placeholder="e.g. Veg Spring Roll"
                      style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-primary)', color: 'white', outline: 'none', fontSize: '14px' }}
                    />
                  </div>
                  <div style={{ display: 'flex', gap: '10px' }}>
                    <div style={{ flex: 2 }}>
                      <label style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>Price (₹)</label>
                      <input 
                        type="number" 
                        value={newProdPrice} 
                        onChange={(e) => setNewProdPrice(e.target.value)}
                        placeholder="e.g. 150"
                        style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-primary)', color: 'white', outline: 'none', fontSize: '14px' }}
                      />
                    </div>
                    <div style={{ flex: 1 }}>
                      <label style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>Emoji</label>
                      <input 
                        type="text" 
                        value={newProdEmoji} 
                        onChange={(e) => setNewProdEmoji(e.target.value)}
                        placeholder="🍛"
                        style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-primary)', color: 'white', outline: 'none', fontSize: '14px', textAlign: 'center' }}
                      />
                    </div>
                    <div style={{ flex: 2 }}>
                      <label style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>Stock Qty</label>
                      <input 
                        type="number" 
                        value={newProdStock} 
                        onChange={(e) => setNewProdStock(e.target.value)}
                        placeholder="e.g. 10"
                        style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-primary)', color: 'white', outline: 'none', fontSize: '14px' }}
                      />
                    </div>
                  </div>
                  <div>
                    <label style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>Sell Unit Option</label>
                    <select 
                      value={newProdUnit} 
                      onChange={(e) => setNewProdUnit(e.target.value)}
                      style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-primary)', color: 'white', outline: 'none', fontSize: '14px' }}
                    >
                      <option value="count">Count (1, 2, 3...)</option>
                      <option value="kg">Weight - Grams/Kg (0.25, 0.5, 0.75, 1.0...)</option>
                      <option value="liter">Volume - Liters (250ml, 500ml, 750ml, 1L...)</option>
                    </select>
                  </div>
                </>
              )}

              {/* CASE 3: REMOVE CATEGORY */}
              {editorAction === 'remove' && editorTarget === 'category' && (
                <div>
                  <label style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>Select Category to Remove</label>
                  <select 
                    value={removeCategoryId} 
                    onChange={(e) => setRemoveCategoryId(e.target.value)}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-primary)', color: 'white', outline: 'none', fontSize: '14px' }}
                  >
                    {menuCategories.filter(c => c.id !== 'favourites').map(cat => (
                      <option key={cat.id} value={cat.id}>{cat.name} ({cat.emoji})</option>
                    ))}
                  </select>
                  <span style={{ display: 'block', marginTop: '8px', fontSize: '11px', color: '#ff4d4d', lineHeight: '1.4' }}>
                    ⚠️ Warning: Removing a category will permanently delete all the products associated with it.
                  </span>
                </div>
              )}

              {/* CASE 4: REMOVE PRODUCT */}
              {editorAction === 'remove' && editorTarget === 'product' && (
                <>
                  <div>
                    <label style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>Filter by Category</label>
                    <select 
                      value={removeProductCategoryId} 
                      onChange={(e) => setRemoveProductCategoryId(e.target.value)}
                      style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-primary)', color: 'white', outline: 'none', fontSize: '14px' }}
                    >
                      {menuCategories.filter(c => c.id !== 'favourites').map(cat => (
                        <option key={cat.id} value={cat.id}>{cat.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>Select Product to Remove</label>
                    <select 
                      value={removeProductId} 
                      onChange={(e) => setRemoveProductId(e.target.value)}
                      style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-primary)', color: 'white', outline: 'none', fontSize: '14px' }}
                    >
                      {(menuProducts[removeProductCategoryId] || []).length > 0 ? (
                        (menuProducts[removeProductCategoryId] || []).map(prod => (
                          <option key={prod.id} value={prod.id}>{prod.name} (₹{prod.price})</option>
                        ))
                      ) : (
                        <option value="">No products in this category</option>
                      )}
                    </select>
                  </div>
                </>
              )}

            </div>

            {/* Action Buttons */}
            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', width: '100%', marginTop: '16px' }}>
              <button 
                type="button"
                onClick={() => setShowMenuEditorModal(false)}
                style={{ 
                  backgroundColor: 'rgba(255,255,255,0.05)', 
                  border: '1px solid var(--border-color)',
                  flex: 1, 
                  padding: '10px', 
                  borderRadius: '10px', 
                  color: 'white', 
                  cursor: 'pointer',
                  fontWeight: '600',
                  fontSize: '13px',
                  transition: 'background-color 0.2s'
                }}
                onMouseEnter={(e) => e.target.style.backgroundColor = 'var(--border-color)'}
                onMouseLeave={(e) => e.target.style.backgroundColor = 'rgba(255,255,255,0.05)'}
              >
                Cancel
              </button>
              
              {editorAction === 'add' ? (
                <button 
                  type="button"
                  onClick={editorTarget === 'category' ? handleAddCategory : handleAddProduct}
                  style={{ 
                    backgroundColor: 'var(--accent-green)', 
                    border: 'none',
                    flex: 1, 
                    padding: '10px', 
                    borderRadius: '10px', 
                    color: 'white', 
                    cursor: 'pointer',
                    fontWeight: '600',
                    fontSize: '13px',
                    transition: 'opacity 0.2s'
                  }}
                  onMouseEnter={(e) => e.target.style.opacity = '0.9'}
                  onMouseLeave={(e) => e.target.style.opacity = '1'}
                >
                  Add Now
                </button>
              ) : (
                <button 
                  type="button"
                  onClick={editorTarget === 'category' ? handleRemoveCategory : handleRemoveProduct}
                  style={{ 
                    backgroundColor: '#ef4444', 
                    border: 'none',
                    flex: 1, 
                    padding: '10px', 
                    borderRadius: '10px', 
                    color: 'white', 
                    cursor: 'pointer',
                    fontWeight: '600',
                    fontSize: '13px',
                    transition: 'opacity 0.2s'
                  }}
                  onMouseEnter={(e) => e.target.style.opacity = '0.9'}
                  onMouseLeave={(e) => e.target.style.opacity = '1'}
                >
                  Remove Now
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

