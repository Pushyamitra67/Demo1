from django.shortcuts import render
from store.models import user


def sample(request):
    return render(request,'sample.html')

def create(request):
    if request.method=='POST':
        eid=request.POST('uid')
        ename=request.POST('uname')
        email=request.POST('email')
        eaddress=request.POST('address')
        mobile=request.POST('phno')
        user.objescts.create(uid=eid,uname=ename,email=email,address=eaddress,phno=mobile)
        user.save()
    return render(request,'sample.html')

def home(request):
    return render(request,'home.html')
   