from django.shortcuts import render,redirect

from .models import UserRegister

def index(request):
    return render(request,'index.html')

def register(request):
    if request.method=="POST":
        name=request.POST['name']
        email=request.POST['email']
        password=request.POST['password']
        
        UserRegister.objects.create(name=name,email=email,password=password)
        return render(request,'register.html',{'msg':'You have successfully registered'})
    return render(request,'register.html')

def login(request):
    if request.method=="POST":
        email=request.POST['email']
        password=request.POST['password']
        
        user = UserRegister.objects.filter(email=email,password=password).first()
        if user:
            request.session['user'] = user.email
            return redirect('home')
        else:
            return render(request,'login.html',{'error':'invalid pass or email'})
    return render(request,'login.html')

def home(request):
    if 'user' in request.session:
        return render(request,'home.html')
    return redirect('login')
def logout(request):
    request.session.flush()
    return redirect('index')

# Create your views here.
